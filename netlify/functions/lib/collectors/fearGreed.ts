import type { IndicatorSeries, TimePoint } from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  classifyFearGreed,
  createSeedFearGreed,
  formatKstShortDateTime,
} from "../seedData.ts";

interface CnnFearGreedResponse {
  fear_and_greed?: {
    score?: number;
    rating?: string;
    timestamp?: string;
    previous_close?: number;
  };
  fear_and_greed_historical?: {
    data?: Array<{ x?: number; y?: number; rating?: string }>;
  };
}

export async function collectFearGreed(
  previous?: IndicatorSeries
): Promise<IndicatorSeries> {
  try {
    const startDate = new Date(Date.now() - 365 * 5 * 86400 * 1000)
      .toISOString()
      .slice(0, 10);
    const url = `https://production.dataviz.cnn.io/index/fearandgreed/graphdata/${startDate}`;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
        Referer: "https://edition.cnn.com/markets/fear-and-greed",
        Origin: "https://edition.cnn.com",
      },
    });

    if (!res.ok) {
      throw new Error(`CNN Fear & Greed HTTP ${res.status}`);
    }

    const data = (await res.json()) as CnnFearGreedResponse;
    const hist = data.fear_and_greed_historical?.data ?? [];

    const dedup = new Map<number, number>();
    for (const item of hist) {
      if (typeof item.x === "number" && typeof item.y === "number") {
        const sec = Math.floor(item.x / 1000);
        // Bucket by UTC day to avoid duplicate timestamps in lightweight-charts
        const daySec = Math.floor(sec / 86400) * 86400;
        dedup.set(daySec, Number(item.y.toFixed(1)));
      }
    }

    const points: TimePoint[] = Array.from(dedup.entries())
      .map(([time, value]) => ({ time, value }))
      .sort((a, b) => a.time - b.time);

    if (points.length < 5) {
      throw new Error("CNN Fear & Greed returned too few points");
    }

    const latestScore =
      typeof data.fear_and_greed?.score === "number"
        ? Number(data.fear_and_greed.score.toFixed(1))
        : points[points.length - 1].value;

    const latestTs = data.fear_and_greed?.timestamp
      ? Math.floor(new Date(data.fear_and_greed.timestamp).getTime() / 1000)
      : points[points.length - 1].time;

    points[points.length - 1].value = latestScore;

    const series = buildSeriesFromPoints(
      "fearGreed",
      points,
      `${formatKstShortDateTime(latestTs)} 기준`,
      "live",
      "CNN Fear & Greed Index",
      classifyFearGreed(latestScore)
    );

    if (typeof data.fear_and_greed?.previous_close === "number") {
      const prev = Number(data.fear_and_greed.previous_close.toFixed(1));
      series.previousValue = prev;
      series.change = Number((latestScore - prev).toFixed(1));
      series.changePercent = prev !== 0 ? ((latestScore - prev) / prev) * 100 : 0;
    }

    return series;
  } catch (err) {
    console.warn("[collector:fearGreed] failed, using fallback:", err);
    return previous ?? createSeedFearGreed();
  }
}
