import type { RangeKey, TimePoint } from "../types/indicators";

export const RANGE_LABELS: Record<RangeKey, string> = {
  "24h": "24시간",
  "7d": "7일",
  "30d": "30일",
  "1m": "1개월",
  "3m": "3개월",
  "1y": "1년",
  "3y": "3년",
  "5y": "5년",
  all: "전체",
};

const RANGE_SECONDS: Record<Exclude<RangeKey, "all">, number> = {
  "24h": 24 * 3600,
  "7d": 7 * 86400,
  "30d": 30 * 86400,
  "1m": 31 * 86400,
  "3m": 92 * 86400,
  "1y": 366 * 86400,
  "3y": 3 * 366 * 86400,
  "5y": 5 * 366 * 86400,
};

export function sliceByRange(points: TimePoint[], range: RangeKey): TimePoint[] {
  if (points.length === 0 || range === "all") return points;
  const latest = points[points.length - 1].time;
  const cutoff = latest - RANGE_SECONDS[range];
  const filtered = points.filter((p) => p.time >= cutoff);
  return filtered.length >= 2 ? filtered : points.slice(-Math.min(points.length, 24));
}

export function formatTrillionDelta(changeTrillion: number, changePercent: number): string {
  const sign = changeTrillion >= 0 ? "+" : "-";
  const abs = Math.abs(changeTrillion);
  const pctSign = changePercent >= 0 ? "+" : "";
  if (abs < 1) {
    const eok = abs * 10000;
    return `${sign}${eok.toFixed(1)}억원 (${pctSign}${changePercent.toFixed(2)}%)`;
  }
  return `${sign}${abs.toFixed(2)}조원 (${pctSign}${changePercent.toFixed(2)}%)`;
}

export function formatWonDelta(change: number, changePercent: number): string {
  const sign = change >= 0 ? "+" : "";
  const pctSign = changePercent >= 0 ? "+" : "";
  return `${sign}${change.toFixed(2)}원 (${pctSign}${changePercent.toFixed(2)}%)`;
}

export function formatBpDelta(changePctPoint: number): string {
  const sign = changePctPoint >= 0 ? "+" : "";
  const bp = Math.round(changePctPoint * 100);
  const bpSign = bp >= 0 ? "+" : "";
  return `${sign}${changePctPoint.toFixed(2)}%p (${bpSign}${bp}bp)`;
}

export function formatPointDelta(change: number, changePercent: number): string {
  const sign = change >= 0 ? "+" : "";
  const pctSign = changePercent >= 0 ? "+" : "";
  return `${sign}${change.toFixed(2)}pt (${pctSign}${changePercent.toFixed(2)}%)`;
}

export function formatHoverTime(tsSec: number, isHourly: boolean): string {
  const kst = new Date(tsSec * 1000 + 9 * 3600 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  if (!isHourly) return `${y}.${m}.${d}`;
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mm = String(kst.getUTCMinutes()).padStart(2, "0");
  return `${m}.${d} ${hh}:${mm}`;
}
