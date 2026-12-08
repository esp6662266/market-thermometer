import type { IndicatorSeries, TimePoint } from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedVix,
  formatKstDotDate,
} from "../seedData.ts";

async function fetchVixFromFred(apiKey: string): Promise<IndicatorSeries> {
  const start = new Date(Date.now() - 365 * 5 * 86400 * 1000)
    .toISOString()
    .slice(0, 10);
  const url = new URL("https://api.stlouisfed.org/fred/series/observations");
  url.searchParams.set("series_id", "VIXCLS");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("observation_start", start);

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`FRED HTTP ${res.status}`);

  const json = (await res.json()) as {
    observations?: Array<{ date: string; value: string }>;
  };
  const points: TimePoint[] = [];
  for (const obs of json.observations ?? []) {
    const val = Number(obs.value);
    if (!Number.isFinite(val)) continue;
    const ts = Math.floor(new Date(`${obs.date}T00:00:00Z`).getTime() / 1000);
    points.push({ time: ts, value: Number(val.toFixed(2)) });
  }
  if (points.length < 5) throw new Error("FRED returned insufficient VIX points");

  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "vix",
    points,
    `${lastDate} 미국 거래일 · 종가`,
    "live",
    "FRED (VIXCLS)"
  );
}

async function fetchVixFromCboeCsv(): Promise<IndicatorSeries> {
  const url =
    "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv";
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: "text/csv,text/plain,*/*" },
  });
  if (!res.ok) throw new Error(`CBOE CSV HTTP ${res.status}`);

  const text = await res.text();
  const lines = text.trim().split(/\r?\n/);
  // Header: DATE,OPEN,HIGH,LOW,CLOSE (MM/DD/YYYY)
  const cutoffSec = Math.floor(Date.now() / 1000) - 365 * 6 * 86400;
  const dedup = new Map<number, number>();

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(",");
    if (parts.length < 5) continue;
    const [mStr, dStr, yStr] = parts[0].trim().split("/");
    const close = Number(parts[4]);
    if (!mStr || !dStr || !yStr || !Number.isFinite(close)) continue;

    const ts = Math.floor(
      Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)) / 1000
    );
    if (ts >= cutoffSec) {
      dedup.set(ts, Number(close.toFixed(2)));
    }
  }

  const points: TimePoint[] = Array.from(dedup.entries())
    .map(([time, value]) => ({ time, value }))
    .sort((a, b) => a.time - b.time);

  if (points.length < 5) throw new Error("CBOE CSV returned insufficient points");

  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "vix",
    points,
    `${lastDate} 미국 거래일 · 종가`,
    "live",
    "CBOE 공식 VIX 일별 종가"
  );
}

async function fetchVixFromYahoo(): Promise<IndicatorSeries> {
  const url =
    "https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?range=5y&interval=1d";
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`Yahoo VIX HTTP ${res.status}`);

  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: { quote?: Array<{ close?: Array<number | null> }> };
      }>;
    };
  };

  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];

  const dedup = new Map<number, number>();
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i];
    const c = closes[i];
    if (typeof t === "number" && typeof c === "number" && Number.isFinite(c)) {
      const daySec = Math.floor(t / 86400) * 86400;
      dedup.set(daySec, Number(c.toFixed(2)));
    }
  }

  const points: TimePoint[] = Array.from(dedup.entries())
    .map(([time, value]) => ({ time, value }))
    .sort((a, b) => a.time - b.time);

  if (points.length < 5) throw new Error("Yahoo VIX returned insufficient points");

  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "vix",
    points,
    `${lastDate} 미국 거래일 · 종가`,
    "live",
    "Yahoo Finance (^VIX)"
  );
}

export async function collectVix(
  fredApiKey: string | undefined,
  previous?: IndicatorSeries
): Promise<IndicatorSeries> {
  if (fredApiKey) {
    try {
      return await fetchVixFromFred(fredApiKey);
    } catch (err) {
      console.warn("[collector:vix] FRED failed:", err);
    }
  }

  try {
    return await fetchVixFromCboeCsv();
  } catch (err) {
    console.warn("[collector:vix] CBOE CSV failed:", err);
  }

  try {
    return await fetchVixFromYahoo();
  } catch (err) {
    console.warn("[collector:vix] Yahoo failed, using fallback:", err);
    return previous ?? createSeedVix();
  }
}
