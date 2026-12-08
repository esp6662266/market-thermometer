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

interface SpotQuote {
  price: number;
  changePct: number;
}

const VARIANT_MATCHERS: Array<{ key: string; pattern: RegExp }> = [
  { key: "DDR5 32GB", pattern: /DDR5\s+RDIMM\s+32GB/i },
  { key: "DDR5 16GB", pattern: /DDR5\s+UDIMM\s+16GB/i },
  { key: "DDR4 16GB", pattern: /DDR4\s+UDIMM\s+16GB/i },
  { key: "DDR5 16Gb", pattern: /DDR5\s+16Gb\s+\(2Gx8\)\s+4800/i },
];

function mergeDailyPoint(existing: TimePoint[], todaySec: number, value: number): TimePoint[] {
  const map = new Map<number, number>();
  for (const p of existing) map.set(p.time, p.value);
  map.set(todaySec, value);
  return Array.from(map.entries())
    .map(([time, v]) => ({ time, value: v }))
    .sort((a, b) => a.time - b.time);
}

/**
 * Parses live DRAM spot prices directly from DRAMeXchange public homepage table.
 * Zero API key required; merges each day's live reading into accumulated Blobs history.
 */
async function fetchDramExchangeQuotes(): Promise<Record<string, SpotQuote>> {
  const res = await fetch("https://www.dramexchange.com/", {
    signal: AbortSignal.timeout(8000),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
  });
  if (!res.ok) throw new Error(`DRAMeXchange HTTP ${res.status}`);

  const html = await res.text();
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) =>
    [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)]
      .map((c) => c[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
  );

  const found: Record<string, SpotQuote> = {};
  for (const cells of rows) {
    if (cells.length < 7) continue;
    const itemName = cells[0];
    for (const matcher of VARIANT_MATCHERS) {
      if (found[matcher.key]) continue;
      if (!matcher.pattern.test(itemName)) continue;

      // Table columns: [Item, Daily High, Daily Low, Session High, Session Low, Session Average, Session Change %]
      const avgPrice = Number(cells[5].replace(/,/g, ""));
      const pctMatch = cells[6].match(/([+-]?\d+(?:\.\d+)?)/);
      const changePct = pctMatch ? Number(pctMatch[1]) : 0;

      if (Number.isFinite(avgPrice) && avgPrice > 0) {
        found[matcher.key] = {
          price: Number(avgPrice.toFixed(3)),
          changePct,
        };
      }
    }
  }

  return found;
}

export async function collectDram(
  previous?: DramSeriesMap
): Promise<DramSeriesMap> {
  const base = previous ?? createSeedDram();

  try {
    const quotes = await fetchDramExchangeQuotes();
    const matchedKeys = Object.keys(quotes);
    if (matchedKeys.length === 0) {
      throw new Error("No matching DRAM spot rows found on DRAMeXchange");
    }

    const now = new Date();
    const todayUtcSec = Math.floor(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000
    );
    const todayLabel = `${formatKstDotDate(todayUtcSec)} 기준 · 모듈 현물가격`;

    const variants: Record<string, IndicatorSeries> = { ...base.variants };
    for (const key of matchedKeys) {
      const q = quotes[key];
      const existingPts = base.variants[key]?.points ?? [];
      const merged = mergeDailyPoint(existingPts, todayUtcSec, q.price);

      // Anchor previous point using reported session change % when available
      const prevValue =
        q.changePct !== 0
          ? Number((q.price / (1 + q.changePct / 100)).toFixed(3))
          : q.price;

      const series = buildSeriesFromPoints(
        "dram",
        merged,
        todayLabel,
        "live",
        "DRAMeXchange 실시간 현물가격"
      );
      series.previousValue = prevValue;
      series.change = Number((q.price - prevValue).toFixed(3));
      series.changePercent = q.changePct;
      variants[key] = series;
    }

    return {
      defaultVariant: variants[base.defaultVariant]
        ? base.defaultVariant
        : matchedKeys[0],
      variants,
    };
  } catch (err) {
    console.warn("[collector:dram] DRAMeXchange failed, using fallback:", err);
    return base;
  }
}
