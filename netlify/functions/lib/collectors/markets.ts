import type {
  BtcSeriesMap,
  IndicatorSeries,
  TimePoint,
} from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedBtc,
  createSeedSox,
  formatKstDotDate,
} from "../seedData.ts";

interface NaverWorldIndexRow {
  localTradedAt?: string;
  closePrice?: string;
}

/**
 * Fetches Philadelphia Semiconductor Index (.SOX) daily closes from Naver Stock API.
 * 6 pages x 60 rows = ~360 trading days (~1.5 years), zero API key.
 */
export async function collectSox(
  previous?: IndicatorSeries
): Promise<IndicatorSeries> {
  try {
    const pages = [1, 2, 3, 4, 5, 6];
    const results = await Promise.allSettled(
      pages.map(async (page) => {
        const url = `https://api.stock.naver.com/index/.SOX/price?page=${page}&pageSize=60`;
        const res = await fetch(url, {
          signal: AbortSignal.timeout(7000),
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            Accept: "application/json",
          },
        });
        if (!res.ok) throw new Error(`Naver .SOX HTTP ${res.status}`);
        return (await res.json()) as NaverWorldIndexRow[];
      })
    );

    const dedup = new Map<number, number>();
    for (const r of results) {
      if (r.status !== "fulfilled" || !Array.isArray(r.value)) continue;
      for (const row of r.value) {
        if (!row.localTradedAt || !row.closePrice) continue;
        const datePart = row.localTradedAt.slice(0, 10);
        const ts = Math.floor(new Date(`${datePart}T00:00:00Z`).getTime() / 1000);
        const close = Number(row.closePrice.replace(/,/g, ""));
        if (!Number.isNaN(ts) && Number.isFinite(close) && close > 0) {
          dedup.set(ts, Number(close.toFixed(2)));
        }
      }
    }

    const points: TimePoint[] = Array.from(dedup.entries())
      .map(([time, value]) => ({ time, value }))
      .sort((a, b) => a.time - b.time);

    if (points.length < 10) {
      throw new Error("Naver .SOX returned insufficient points");
    }

    const lastDate = formatKstDotDate(points[points.length - 1].time);
    return buildSeriesFromPoints(
      "sox",
      points,
      `${lastDate} 미국 거래일 · 종가`,
      "live",
      "네이버 해외증시 (.SOX)"
    );
  } catch (err) {
    console.warn("[collector:sox] failed, using fallback:", err);
    return previous ?? createSeedSox();
  }
}

async function fetchBtcUsdKraken(): Promise<IndicatorSeries> {
  const url =
    "https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1440";
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Kraken XBTUSD HTTP ${res.status}`);

  const json = (await res.json()) as {
    result?: Record<string, unknown>;
  };
  const ohlc = Object.values(json.result ?? {}).find(Array.isArray) as
    | Array<[number, string, string, string, string, ...unknown[]]>
    | undefined;

  if (!ohlc || ohlc.length < 10) {
    throw new Error("Kraken XBTUSD returned insufficient candles");
  }

  const dedup = new Map<number, number>();
  for (const row of ohlc) {
    const t = Number(row[0]);
    const close = Number(row[4]);
    if (Number.isFinite(t) && Number.isFinite(close) && close > 0) {
      dedup.set(t, Number(close.toFixed(1)));
    }
  }

  const points: TimePoint[] = Array.from(dedup.entries())
    .map(([time, value]) => ({ time, value }))
    .sort((a, b) => a.time - b.time);

  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "btc",
    points,
    `${lastDate} 기준 · Kraken 일봉`,
    "live",
    "Kraken 공개 API (XBT/USD)"
  );
}

async function fetchBtcKrwUpbit(): Promise<IndicatorSeries> {
  const url =
    "https://api.upbit.com/v1/candles/days?market=KRW-BTC&count=200";
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Upbit KRW-BTC HTTP ${res.status}`);

  const rows = (await res.json()) as Array<{
    candle_date_time_utc?: string;
    trade_price?: number;
  }>;

  const dedup = new Map<number, number>();
  for (const row of rows) {
    if (!row.candle_date_time_utc || typeof row.trade_price !== "number") continue;
    const datePart = row.candle_date_time_utc.slice(0, 10);
    const ts = Math.floor(new Date(`${datePart}T00:00:00Z`).getTime() / 1000);
    if (!Number.isNaN(ts) && row.trade_price > 0) {
      dedup.set(ts, Math.round(row.trade_price));
    }
  }

  const points: TimePoint[] = Array.from(dedup.entries())
    .map(([time, value]) => ({ time, value }))
    .sort((a, b) => a.time - b.time);

  if (points.length < 10) {
    throw new Error("Upbit KRW-BTC returned insufficient candles");
  }

  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "btc",
    points,
    `${lastDate} 기준 · 업비트 일봉`,
    "live",
    "Upbit 공개 API (KRW-BTC)"
  );
}

/**
 * Fetches Bitcoin daily series in both USD (Kraken, ~2Y) and KRW (Upbit, ~200D).
 */
export async function collectBtc(previous?: BtcSeriesMap): Promise<BtcSeriesMap> {
  const base = previous ?? createSeedBtc();
  const [usdRes, krwRes] = await Promise.allSettled([
    fetchBtcUsdKraken(),
    fetchBtcKrwUpbit(),
  ]);

  const currencies: Record<string, IndicatorSeries> = { ...base.currencies };
  if (usdRes.status === "fulfilled") currencies["BTC/USD"] = usdRes.value;
  if (krwRes.status === "fulfilled") currencies["BTC/KRW"] = krwRes.value;

  return {
    defaultCurrency: base.defaultCurrency,
    currencies,
  };
}
