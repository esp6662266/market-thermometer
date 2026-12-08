import type {
  DramSeriesMap,
  IndicatorSeries,
  TimePoint,
} from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedDram,
  formatKstDotDate,
} from "../seedData.ts";

type CustomDramFeed = Record<
  string,
  Array<{ time: string | number; value: number }>
>;

function parseTimeToSec(t: string | number): number | null {
  if (typeof t === "number" && Number.isFinite(t)) {
    return t > 1e12 ? Math.floor(t / 1000) : Math.floor(t);
  }
  if (typeof t === "string") {
    const ms = Date.parse(t);
    if (!Number.isNaN(ms)) return Math.floor(ms / 1000);
  }
  return null;
}

export async function collectDram(
  customFeedUrl: string | undefined,
  previous?: DramSeriesMap
): Promise<DramSeriesMap> {
  const base = previous ?? createSeedDram();

  if (!customFeedUrl) {
    return base;
  }

  try {
    const res = await fetch(customFeedUrl, {
      signal: AbortSignal.timeout(7000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`DRAM feed HTTP ${res.status}`);

    const feed = (await res.json()) as CustomDramFeed;
    const variants: Record<string, IndicatorSeries> = { ...base.variants };
    let updatedCount = 0;

    for (const [variantName, rows] of Object.entries(feed)) {
      if (!Array.isArray(rows) || rows.length < 2) continue;
      const dedup = new Map<number, number>();
      for (const row of rows) {
        const ts = parseTimeToSec(row.time);
        if (ts !== null && typeof row.value === "number" && Number.isFinite(row.value)) {
          dedup.set(ts, Number(row.value.toFixed(3)));
        }
      }
      const points: TimePoint[] = Array.from(dedup.entries())
        .map(([time, value]) => ({ time, value }))
        .sort((a, b) => a.time - b.time);

      if (points.length >= 2) {
        const lastDate = formatKstDotDate(points[points.length - 1].time);
        variants[variantName] = buildSeriesFromPoints(
          "dram",
          points,
          `${lastDate} 기준 · 모듈 현물가격`,
          "live",
          "커스텀 DRAM 현물가격 피드"
        );
        updatedCount++;
      }
    }

    if (updatedCount === 0) return base;

    return {
      defaultVariant: variants[base.defaultVariant]
        ? base.defaultVariant
        : Object.keys(variants)[0],
      variants,
    };
  } catch (err) {
    console.warn("[collector:dram] failed, using fallback:", err);
    return base;
  }
}
