import type {
  HanRiverSeriesMap,
  IndicatorSeries,
  TimePoint,
} from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedHanRiver,
  formatKstShortDateTime,
} from "../seedData.ts";

interface SeoulWposRow {
  SITE_ID?: string;
  MSR_DATE?: string; // YYYYMMDD
  MSR_TIME?: string; // HH:MM or HHMM
  W_TEMP?: string;
}

const TARGET_STATIONS = ["중랑천", "노량진", "선유", "탄천", "안양천"];

function mergeRollingPoints(
  existing: TimePoint[],
  incoming: TimePoint[]
): TimePoint[] {
  const map = new Map<number, number>();
  for (const p of existing) map.set(p.time, p.value);
  for (const p of incoming) map.set(p.time, p.value);

  const cutoff = Math.floor(Date.now() / 1000) - 35 * 86400;
  return Array.from(map.entries())
    .filter(([t]) => t >= cutoff)
    .map(([time, value]) => ({ time, value }))
    .sort((a, b) => a.time - b.time);
}

function parseKstSeoulTimestamp(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !/^\d{8}$/.test(dateStr)) return null;
  const cleanTime = (timeStr ?? "0000").replace(/[^0-9]/g, "").padStart(4, "0");
  const y = Number(dateStr.slice(0, 4));
  const m = Number(dateStr.slice(4, 6)) - 1;
  const d = Number(dateStr.slice(6, 8));
  const hh = Number(cleanTime.slice(0, 2));
  const mm = Number(cleanTime.slice(2, 4));
  // Convert KST (UTC+9) to UTC epoch seconds
  return Math.floor((Date.UTC(y, m, d, hh, mm) - 9 * 3600 * 1000) / 1000);
}

async function fetchFromSeoulApi(
  apiKey: string,
  base: HanRiverSeriesMap
): Promise<HanRiverSeriesMap> {
  const url = `http://openapi.seoul.go.kr:8088/${encodeURIComponent(
    apiKey
  )}/json/WPOSInformationTime/1/200/`;

  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Seoul Open API HTTP ${res.status}`);

  const json = (await res.json()) as {
    WPOSInformationTime?: { row?: SeoulWposRow[] };
  };
  const rows = json.WPOSInformationTime?.row ?? [];
  if (rows.length === 0) throw new Error("Seoul Open API returned empty rows");

  const grouped = new Map<string, TimePoint[]>();
  for (const row of rows) {
    const site = (row.SITE_ID ?? "").trim();
    const temp = Number(row.W_TEMP);
    const ts = parseKstSeoulTimestamp(row.MSR_DATE, row.MSR_TIME);
    if (!site || !Number.isFinite(temp) || ts === null) continue;

    const list = grouped.get(site) ?? [];
    list.push({ time: ts, value: Number(temp.toFixed(1)) });
    grouped.set(site, list);
  }

  const stations: Record<string, IndicatorSeries> = { ...base.stations };
  let updated = 0;

  for (const stationName of TARGET_STATIONS) {
    const incoming = grouped.get(stationName);
    if (!incoming || incoming.length === 0) continue;
    const prevPoints = base.stations[stationName]?.points ?? [];
    const merged = mergeRollingPoints(prevPoints, incoming);
    const lastTs = merged[merged.length - 1].time;
    stations[stationName] = buildSeriesFromPoints(
      "hanRiver",
      merged,
      `${formatKstShortDateTime(lastTs)} 측정`,
      "live",
      "서울시 열린데이터광장 WPOSInformationTime"
    );
    updated++;
  }

  if (updated === 0) throw new Error("No target stations matched in Seoul API");
  return {
    defaultStation: base.defaultStation,
    stations,
  };
}

async function fetchFromHangangLife(
  base: HanRiverSeriesMap
): Promise<HanRiverSeriesMap> {
  const res = await fetch("https://api.hangang.life/", {
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`hangang.life HTTP ${res.status}`);

  const json = (await res.json()) as {
    DATAs?: {
      DATA?: {
        HANGANG?: Record<
          string,
          { TEMP?: number | string; LAST_UPDATE?: string }
        >;
      };
    };
  };

  const hangang = json.DATAs?.DATA?.HANGANG;
  if (!hangang) throw new Error("Unexpected hangang.life payload");

  const stations: Record<string, IndicatorSeries> = { ...base.stations };
  let updated = 0;

  for (const stationName of TARGET_STATIONS) {
    const entry = hangang[stationName];
    const temp = Number(entry?.TEMP);
    if (!entry || !Number.isFinite(temp)) continue;

    const parsedMs = entry.LAST_UPDATE
      ? Date.parse(entry.LAST_UPDATE.replace(" ", "T") + "+09:00")
      : Date.now();
    const ts = Number.isNaN(parsedMs)
      ? Math.floor(Date.now() / 1000)
      : Math.floor(parsedMs / 1000);

    const prevPoints = base.stations[stationName]?.points ?? [];
    const merged = mergeRollingPoints(prevPoints, [
      { time: ts, value: Number(temp.toFixed(1)) },
    ]);
    stations[stationName] = buildSeriesFromPoints(
      "hanRiver",
      merged,
      `${formatKstShortDateTime(ts)} 측정`,
      "live",
      "한강 수온 실시간 (hangang.life)"
    );
    updated++;
  }

  if (updated === 0) throw new Error("No stations updated from hangang.life");
  return {
    defaultStation: base.defaultStation,
    stations,
  };
}

export async function collectHanRiver(
  seoulApiKey: string | undefined,
  previous?: HanRiverSeriesMap
): Promise<HanRiverSeriesMap> {
  const base = previous ?? createSeedHanRiver();

  if (seoulApiKey) {
    try {
      return await fetchFromSeoulApi(seoulApiKey, base);
    } catch (err) {
      console.warn("[collector:hanRiver] Seoul API failed:", err);
    }
  }

  try {
    return await fetchFromHangangLife(base);
  } catch (err) {
    console.warn("[collector:hanRiver] public fallback failed:", err);
    return base;
  }
}
