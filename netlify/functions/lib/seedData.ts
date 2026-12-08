import type {
  BtcSeriesMap,
  DashboardPayload,
  DramSeriesMap,
  HanRiverSeriesMap,
  IndicatorId,
  IndicatorSeries,
  TimePoint,
  UsIndexSeriesMap,
} from "../../../src/types/indicators.ts";

/** Deterministic pseudo-random generator so fallback series stay stable across reloads */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function formatKstDateTime(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mm = String(kst.getUTCMinutes()).padStart(2, "0");
  const ss = String(kst.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss} KST`;
}

export function formatKstDotDate(tsSec: number): string {
  const kst = new Date(tsSec * 1000 + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}

export function formatKstShortDateTime(tsSec: number): string {
  const kst = new Date(tsSec * 1000 + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth() + 1;
  const d = kst.getUTCDate();
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mm = String(kst.getUTCMinutes()).padStart(2, "0");
  return `${y}. ${m}. ${d}. ${hh}:${mm} KST`;
}

export function buildSeriesFromPoints(
  id: IndicatorId,
  points: TimePoint[],
  asOfLabel: string,
  source: IndicatorSeries["source"],
  sourceDetail: string,
  rating?: string
): IndicatorSeries {
  const sorted = [...points].sort((a, b) => a.time - b.time);
  const latest = sorted[sorted.length - 1]?.value ?? 0;
  const prev = sorted[sorted.length - 2]?.value ?? latest;
  const change = latest - prev;
  const changePercent = prev !== 0 ? (change / prev) * 100 : 0;

  return {
    id,
    latestValue: latest,
    previousValue: prev,
    change,
    changePercent,
    asOfLabel,
    source,
    sourceDetail,
    rating,
    points: sorted,
  };
}

function generateDailySeries(opts: {
  seed: number;
  days: number;
  startValue: number;
  endValue: number;
  min: number;
  max: number;
  volatility: number;
  peakAt?: number;
  peakBoost?: number;
  endDate?: Date;
}): TimePoint[] {
  const rng = createRng(opts.seed);
  const end = opts.endDate ?? new Date();
  const endUtcDay = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate()
  );
  const points: TimePoint[] = [];

  let value = opts.startValue;
  for (let i = opts.days - 1; i >= 0; i--) {
    const dayMs = endUtcDay - i * 86400 * 1000;
    const d = new Date(dayMs);
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) continue;

    const progress = (opts.days - 1 - i) / Math.max(1, opts.days - 1);
    let target = opts.startValue + (opts.endValue - opts.startValue) * progress;

    if (opts.peakAt !== undefined && opts.peakBoost !== undefined) {
      const dist = (progress - opts.peakAt) / 0.14;
      target += opts.peakBoost * Math.exp(-dist * dist);
    }

    const drift = (target - value) * 0.08;
    const noise = (rng() - 0.5) * 2 * opts.volatility;
    value = Math.min(opts.max, Math.max(opts.min, value + drift + noise));
    points.push({
      time: Math.floor(dayMs / 1000),
      value: Number(value.toFixed(3)),
    });
  }

  if (points.length >= 2) {
    points[points.length - 1].value = opts.endValue;
  }
  return points;
}

function generateHourlySeries(opts: {
  seed: number;
  hours: number;
  base: number;
  amplitude: number;
  endValue: number;
  min: number;
  max: number;
}): TimePoint[] {
  const rng = createRng(opts.seed);
  const now = new Date();
  now.setUTCMinutes(0, 0, 0);
  const endSec = Math.floor(now.getTime() / 1000);
  const points: TimePoint[] = [];

  let value = opts.base;
  for (let i = opts.hours - 1; i >= 0; i--) {
    const t = endSec - i * 3600;
    const progress = (opts.hours - 1 - i) / Math.max(1, opts.hours - 1);
    const diurnal = Math.sin((t / 3600) * (Math.PI / 12)) * (opts.amplitude * 0.35);
    const seasonalWave = Math.sin(progress * Math.PI * 3.2) * opts.amplitude;
    const target = opts.base + seasonalWave + diurnal;
    value =
      value +
      (target - value) * 0.16 +
      (rng() - 0.5) * opts.amplitude * 0.28;
    value = Math.min(opts.max, Math.max(opts.min, value));
    points.push({
      time: t,
      value: Number(value.toFixed(1)),
    });
  }

  if (points.length > 0) {
    points[points.length - 1].value = opts.endValue;
  }
  return points;
}

export function classifyFearGreed(score: number): string {
  if (score < 25) return "극단적 공포";
  if (score < 45) return "공포";
  if (score < 56) return "중립";
  if (score < 75) return "탐욕";
  return "극단적 탐욕";
}

export function createSeedKofiaBundle() {
  const marginPoints = generateDailySeries({
    seed: 101,
    days: 1095,
    startValue: 18.4,
    endValue: 24.2,
    min: 15.0,
    max: 39.5,
    volatility: 0.45,
    peakAt: 0.82,
    peakBoost: 15.5,
  });
  marginPoints[marginPoints.length - 2].value = 24.16;

  const depositPoints = generateDailySeries({
    seed: 202,
    days: 1095,
    startValue: 53.2,
    endValue: 91.58,
    min: 44.0,
    max: 142.0,
    volatility: 1.9,
    peakAt: 0.78,
    peakBoost: 56.0,
  });
  depositPoints[depositPoints.length - 2].value = 90.47;

  const lastDate = formatKstDotDate(marginPoints[marginPoints.length - 1].time);
  const label = `${lastDate} 기준 · 일별 공표 자료`;

  return {
    marginLoan: buildSeriesFromPoints(
      "marginLoan",
      marginPoints,
      label,
      "fallback",
      "네이버 금융 증시자금동향 (폴백)"
    ),
    investorDeposit: buildSeriesFromPoints(
      "investorDeposit",
      depositPoints,
      label,
      "fallback",
      "네이버 금융 증시자금동향 (폴백)"
    ),
  };
}

export function createSeedUsdKrw(): IndicatorSeries {
  const points = generateDailySeries({
    seed: 311,
    days: 1825,
    startValue: 1290,
    endValue: 1312.32,
    min: 1180,
    max: 1480,
    volatility: 7.5,
    peakAt: 0.74,
    peakBoost: 95,
  });
  points[points.length - 2].value = 1318.1;
  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "usdKrw",
    points,
    `${lastDate} 기준 · 일별 환율`,
    "fallback",
    "원/달러 환율 (폴백)"
  );
}

export function createSeedUs10y(): IndicatorSeries {
  const points = generateDailySeries({
    seed: 412,
    days: 1825,
    startValue: 3.65,
    endValue: 5.01,
    min: 1.5,
    max: 5.4,
    volatility: 0.06,
    peakAt: 0.85,
    peakBoost: 0.35,
  });
  points[points.length - 2].value = 5.08;
  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "us10y",
    points,
    `${lastDate} 미국 거래일 · 종가`,
    "fallback",
    "FRED DGS10 (폴백)"
  );
}

export function createSeedFearGreed(): IndicatorSeries {
  const points = generateDailySeries({
    seed: 505,
    days: 1825,
    startValue: 52,
    endValue: 32.0,
    min: 8,
    max: 88,
    volatility: 4.5,
    peakAt: 0.65,
    peakBoost: 18,
  });
  points[points.length - 2].value = 32.0;
  const lastTs = points[points.length - 1].time;
  return buildSeriesFromPoints(
    "fearGreed",
    points,
    `${formatKstShortDateTime(lastTs)} 기준`,
    "fallback",
    "CNN Fear & Greed (폴백)",
    classifyFearGreed(32.0)
  );
}

export function createSeedVix(): IndicatorSeries {
  const points = generateDailySeries({
    seed: 606,
    days: 1825,
    startValue: 16.5,
    endValue: 23.26,
    min: 11.2,
    max: 41.0,
    volatility: 1.55,
    peakAt: 0.89,
    peakBoost: 14.0,
  });
  points[points.length - 2].value = 21.67;
  const lastTs = points[points.length - 1].time;
  return buildSeriesFromPoints(
    "vix",
    points,
    `${formatKstDotDate(lastTs)} 미국 거래일 · 종가`,
    "fallback",
    "CBOE VIX (폴백)"
  );
}

export function createSeedDram(): DramSeriesMap {
  const configs: Array<{
    key: string;
    seed: number;
    start: number;
    end: number;
    prev: number;
    min: number;
    max: number;
    vol: number;
    peakBoost: number;
  }> = [
    {
      key: "DDR5 32GB",
      seed: 701,
      start: 620,
      end: 1565.0,
      prev: 1644.95,
      min: 480,
      max: 2350,
      vol: 34,
      peakBoost: 780,
    },
    {
      key: "DDR5 16GB",
      seed: 702,
      start: 140,
      end: 244.0,
      prev: 244.34,
      min: 110,
      max: 340,
      vol: 6,
      peakBoost: 85,
    },
    {
      key: "DDR4 16GB",
      seed: 703,
      start: 98,
      end: 162.663,
      prev: 163.05,
      min: 75,
      max: 240,
      vol: 4.5,
      peakBoost: 55,
    },
    {
      key: "DDR5 16Gb",
      seed: 704,
      start: 28,
      end: 56.5,
      prev: 57.1,
      min: 18,
      max: 88,
      vol: 1.8,
      peakBoost: 24,
    },
  ];

  const variants: Record<string, IndicatorSeries> = {};
  for (const cfg of configs) {
    const pts = generateDailySeries({
      seed: cfg.seed,
      days: 365,
      startValue: cfg.start,
      endValue: cfg.end,
      min: cfg.min,
      max: cfg.max,
      volatility: cfg.vol,
      peakAt: 0.85,
      peakBoost: cfg.peakBoost,
    });
    pts[pts.length - 2].value = cfg.prev;
    const lastTs = pts[pts.length - 1].time;
    variants[cfg.key] = buildSeriesFromPoints(
      "dram",
      pts,
      `${formatKstDotDate(lastTs)} 기준 · 모듈 현물가격`,
      "fallback",
      "DRAMeXchange (폴백)"
    );
  }

  return {
    defaultVariant: "DDR5 32GB",
    variants,
  };
}

export function createSeedHanRiver(): HanRiverSeriesMap {
  const stationConfigs = [
    { name: "중랑천", seed: 801, base: 11.8, end: 11.4 },
    { name: "노량진", seed: 802, base: 10.9, end: 10.6 },
    { name: "선유", seed: 803, base: 11.1, end: 10.8 },
    { name: "탄천", seed: 804, base: 12.2, end: 11.9 },
    { name: "안양천", seed: 805, base: 11.6, end: 11.2 },
  ];

  const stations: Record<string, IndicatorSeries> = {};
  for (const st of stationConfigs) {
    const pts = generateHourlySeries({
      seed: st.seed,
      hours: 30 * 24,
      base: st.base,
      amplitude: 3.1,
      endValue: st.end,
      min: 4.5,
      max: 18.5,
    });
    const lastTs = pts[pts.length - 1].time;
    stations[st.name] = buildSeriesFromPoints(
      "hanRiver",
      pts,
      `${formatKstShortDateTime(lastTs)} 측정`,
      "fallback",
      "서울시 한강 수온 (폴백)"
    );
  }

  return {
    defaultStation: "중랑천",
    stations,
  };
}

export function createSeedSox(): IndicatorSeries {
  const points = generateDailySeries({
    seed: 621,
    days: 730,
    startValue: 5200,
    endValue: 8991.85,
    min: 3900,
    max: 11500,
    volatility: 145,
    peakAt: 0.85,
    peakBoost: 1600,
  });
  points[points.length - 2].value = 9362.49;
  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "sox",
    points,
    `${lastDate} 미국 거래일 · 종가`,
    "fallback",
    "필라델피아 반도체 지수 (폴백)"
  );
}

export function createSeedWti(): IndicatorSeries {
  const points = generateDailySeries({
    seed: 622,
    days: 1825,
    startValue: 74.5,
    endValue: 86.72,
    min: 55,
    max: 118,
    volatility: 1.8,
    peakAt: 0.72,
    peakBoost: 14,
  });
  points[points.length - 2].value = 85.4;
  const lastDate = formatKstDotDate(points[points.length - 1].time);
  return buildSeriesFromPoints(
    "wti",
    points,
    `${lastDate} 기준 · 현물가`,
    "fallback",
    "FRED DCOILWTICO (폴백)"
  );
}

export function createSeedUsIndex(): UsIndexSeriesMap {
  const spPoints = generateDailySeries({
    seed: 631,
    days: 1825,
    startValue: 4500,
    endValue: 7222.54,
    min: 3800,
    max: 7600,
    volatility: 48,
  });
  spPoints[spPoints.length - 2].value = 7180.1;

  const ndqPoints = generateDailySeries({
    seed: 632,
    days: 1825,
    startValue: 14200,
    endValue: 23826.04,
    min: 11200,
    max: 25200,
    volatility: 210,
  });
  ndqPoints[ndqPoints.length - 2].value = 23650.2;

  const lastDate = formatKstDotDate(spPoints[spPoints.length - 1].time);
  return {
    defaultIndex: "S&P 500",
    indices: {
      "S&P 500": buildSeriesFromPoints(
        "usIndex",
        spPoints,
        `${lastDate} 미국 거래일 · 종가`,
        "fallback",
        "FRED SP500 (폴백)"
      ),
      나스닥: buildSeriesFromPoints(
        "usIndex",
        ndqPoints,
        `${lastDate} 미국 거래일 · 종가`,
        "fallback",
        "FRED NASDAQCOM (폴백)"
      ),
    },
  };
}

export function createSeedBtc(): BtcSeriesMap {
  const usdPoints = generateDailySeries({
    seed: 641,
    days: 730,
    startValue: 62000,
    endValue: 47815.6,
    min: 38000,
    max: 115000,
    volatility: 1650,
    peakAt: 0.65,
    peakBoost: 36000,
  });
  usdPoints[usdPoints.length - 2].value = 47400.0;

  const krwPoints = generateDailySeries({
    seed: 642,
    days: 365,
    startValue: 84000000,
    endValue: 64251000,
    min: 52000000,
    max: 155000000,
    volatility: 2100000,
    peakAt: 0.62,
    peakBoost: 45000000,
  });
  krwPoints[krwPoints.length - 2].value = 63800000;

  const lastDate = formatKstDotDate(usdPoints[usdPoints.length - 1].time);
  return {
    defaultCurrency: "BTC/USD",
    currencies: {
      "BTC/USD": buildSeriesFromPoints(
        "btc",
        usdPoints,
        `${lastDate} 기준 · 일봉`,
        "fallback",
        "Kraken XBT/USD (폴백)"
      ),
      "BTC/KRW": buildSeriesFromPoints(
        "btc",
        krwPoints,
        `${lastDate} 기준 · 업비트 일봉`,
        "fallback",
        "Upbit KRW-BTC (폴백)"
      ),
    },
  };
}

export function createSeedDashboard(): DashboardPayload {
  const now = new Date();
  const kofia = createSeedKofiaBundle();
  return {
    updatedAt: now.toISOString(),
    updatedAtKst: formatKstDateTime(now),
    indicators: {
      ...kofia,
      usdKrw: createSeedUsdKrw(),
      us10y: createSeedUs10y(),
      fearGreed: createSeedFearGreed(),
      vix: createSeedVix(),
      sox: createSeedSox(),
      wti: createSeedWti(),
    },
    usIndex: createSeedUsIndex(),
    btc: createSeedBtc(),
    dram: createSeedDram(),
    hanRiver: createSeedHanRiver(),
  };
}
