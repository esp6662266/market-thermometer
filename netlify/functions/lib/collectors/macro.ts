import type {
  IndicatorSeries,
  TimePoint,
  UsIndexSeriesMap,
} from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedUs10y,
  createSeedUsIndex,
  createSeedUsdKrw,
  createSeedWti,
  formatKstDotDate,
} from "../seedData.ts";

export async function fetchFredCsv(
  seriesId: string,
  years = 6
): Promise<TimePoint[]> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(
    seriesId
  )}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      "User-Agent": "Mozilla/5.0",
      Accept: "text/csv,text/plain,*/*",
    },
  });
  if (!res.ok) throw new Error(`FRED CSV ${seriesId} HTTP ${res.status}`);

  const text = await res.text();
  const lines = text.trim().split(/\r?\n/);
  const cutoffSec = Math.floor(Date.now() / 1000) - years * 366 * 86400;
  const dedup = new Map<number, number>();

  for (let i = 1; i < lines.length; i++) {
    const [dateStr, valStr] = lines[i].split(",");
    if (!dateStr || !valStr || valStr === ".") continue;
    const val = Number(valStr);
    if (!Number.isFinite(val)) continue;

    const ts = Math.floor(new Date(`${dateStr.trim()}T00:00:00Z`).getTime() / 1000);
    if (!Number.isNaN(ts) && ts >= cutoffSec) {
      dedup.set(ts, Number(val.toFixed(3)));
    }
  }

  return Array.from(dedup.entries())
    .map(([time, value]) => ({ time, value }))
    .sort((a, b) => a.time - b.time);
}

/**
 * Fetches USD/KRW daily series from Frankfurter (ECB reference rates, zero API key).
 * Falls back to FRED DEXKOUS CSV if needed.
 */
export async function collectUsdKrw(
  previous?: IndicatorSeries
): Promise<IndicatorSeries> {
  try {
    const startDate = new Date(Date.now() - 5 * 366 * 86400 * 1000)
      .toISOString()
      .slice(0, 10);
    const url = `https://api.frankfurter.app/${startDate}..?from=USD&to=KRW`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Frankfurter HTTP ${res.status}`);

    const json = (await res.json()) as {
      rates?: Record<string, { KRW?: number }>;
    };
    const rates = json.rates ?? {};

    const points: TimePoint[] = [];
    for (const [dateStr, entry] of Object.entries(rates)) {
      const val = entry?.KRW;
      if (typeof val !== "number" || !Number.isFinite(val)) continue;
      const ts = Math.floor(new Date(`${dateStr}T00:00:00Z`).getTime() / 1000);
      if (!Number.isNaN(ts)) {
        points.push({ time: ts, value: Number(val.toFixed(2)) });
      }
    }
    points.sort((a, b) => a.time - b.time);

    if (points.length < 10) throw new Error("Frankfurter returned too few points");

    const lastDate = formatKstDotDate(points[points.length - 1].time);
    return buildSeriesFromPoints(
      "usdKrw",
      points,
      `${lastDate} 기준 · 일별 환율`,
      "live",
      "Frankfurter (ECB 기준 환율)"
    );
  } catch (err) {
    console.warn("[collector:usdKrw] Frankfurter failed, trying FRED DEXKOUS:", err);
  }

  try {
    const points = await fetchFredCsv("DEXKOUS", 6);
    if (points.length < 10) throw new Error("FRED DEXKOUS returned too few points");
    const lastDate = formatKstDotDate(points[points.length - 1].time);
    return buildSeriesFromPoints(
      "usdKrw",
      points,
      `${lastDate} 기준 · 일별 환율`,
      "live",
      "FRED (DEXKOUS)"
    );
  } catch (err) {
    console.warn("[collector:usdKrw] FRED failed, using fallback:", err);
    return previous ?? createSeedUsdKrw();
  }
}

/**
 * Fetches US 10-Year Treasury Constant Maturity Rate (DGS10) from FRED public CSV.
 */
export async function collectUs10y(
  previous?: IndicatorSeries
): Promise<IndicatorSeries> {
  try {
    const points = await fetchFredCsv("DGS10", 6);
    if (points.length < 10) throw new Error("FRED DGS10 returned too few points");
    const lastDate = formatKstDotDate(points[points.length - 1].time);
    return buildSeriesFromPoints(
      "us10y",
      points,
      `${lastDate} 미국 거래일 · 종가`,
      "live",
      "FRED 공식 CSV (DGS10)"
    );
  } catch (err) {
    console.warn("[collector:us10y] FRED DGS10 failed, using fallback:", err);
    return previous ?? createSeedUs10y();
  }
}

/**
 * Fetches WTI Crude Oil Spot Price (DCOILWTICO) from FRED public CSV.
 */
export async function collectWti(
  previous?: IndicatorSeries
): Promise<IndicatorSeries> {
  try {
    const points = await fetchFredCsv("DCOILWTICO", 6);
    if (points.length < 10) throw new Error("FRED DCOILWTICO returned too few points");
    const lastDate = formatKstDotDate(points[points.length - 1].time);
    return buildSeriesFromPoints(
      "wti",
      points,
      `${lastDate} 기준 · WTI 현물`,
      "live",
      "FRED 공식 CSV (DCOILWTICO)"
    );
  } catch (err) {
    console.warn("[collector:wti] FRED DCOILWTICO failed, using fallback:", err);
    return previous ?? createSeedWti();
  }
}

/**
 * Fetches S&P 500 (SP500) and Nasdaq Composite (NASDAQCOM) from FRED public CSV.
 */
export async function collectUsIndex(
  previous?: UsIndexSeriesMap
): Promise<UsIndexSeriesMap> {
  const base = previous ?? createSeedUsIndex();

  const [spRes, ndqRes] = await Promise.allSettled([
    fetchFredCsv("SP500", 6),
    fetchFredCsv("NASDAQCOM", 6),
  ]);

  const indices: Record<string, IndicatorSeries> = { ...base.indices };

  if (spRes.status === "fulfilled" && spRes.value.length >= 10) {
    const pts = spRes.value;
    const lastDate = formatKstDotDate(pts[pts.length - 1].time);
    indices["S&P 500"] = buildSeriesFromPoints(
      "usIndex",
      pts,
      `${lastDate} 미국 거래일 · 종가`,
      "live",
      "FRED 공식 CSV (SP500)"
    );
  }

  if (ndqRes.status === "fulfilled" && ndqRes.value.length >= 10) {
    const pts = ndqRes.value;
    const lastDate = formatKstDotDate(pts[pts.length - 1].time);
    indices["나스닥"] = buildSeriesFromPoints(
      "usIndex",
      pts,
      `${lastDate} 미국 거래일 · 종가`,
      "live",
      "FRED 공식 CSV (NASDAQCOM)"
    );
  }

  return {
    defaultIndex: base.defaultIndex,
    indices,
  };
}
