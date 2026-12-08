import type { IndicatorSeries, TimePoint } from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedKofiaBundle,
  formatKstDotDate,
} from "../seedData.ts";

export interface KofiaBundle {
  marginLoan: IndicatorSeries;
  investorDeposit: IndicatorSeries;
  unsettled: IndicatorSeries;
  futuresDeposit: IndicatorSeries;
}

interface DataGoKrItem {
  basDt?: string; // YYYYMMDD
  crdtTrdFncgBal?: string; // 신용거래융자 잔고 (백만원 or 원)
  invrDpsgAmt?: string; // 투자자예탁금
  cnsgnTrdUnstlAmt?: string; // 위탁매매 미수금
  futsDpsgAmt?: string; // 장내파생상품 거래예수금
  [key: string]: string | undefined;
}

function parseYyyymmddToUtcSec(yyyymmdd: string): number | null {
  if (!/^\d{8}$/.test(yyyymmdd)) return null;
  const y = Number(yyyymmdd.slice(0, 4));
  const m = Number(yyyymmdd.slice(4, 6)) - 1;
  const d = Number(yyyymmdd.slice(6, 8));
  return Math.floor(Date.UTC(y, m, d) / 1000);
}

/** Normalize KRW/million-KRW amounts into 조원 (trillion KRW) or 억원 (100M KRW) */
function toTrillionKrw(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  // If raw is in 원 (> 1e11)
  if (raw > 1e11) return Number((raw / 1e12).toFixed(3));
  // If raw is in 백만원 (> 1e5)
  if (raw > 1e5) return Number((raw / 1e6).toFixed(3));
  // If raw is in 억원 (> 1e3)
  if (raw > 1e3) return Number((raw / 1e4).toFixed(3));
  return Number(raw.toFixed(3));
}

function toHundredMillionKrw(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  // If raw is in 원 (> 1e10)
  if (raw > 1e10) return Number((raw / 1e8).toFixed(1));
  // If raw is in 백만원 (> 1e4)
  if (raw > 1e4) return Number((raw / 100).toFixed(1));
  return Number(raw.toFixed(1));
}

export async function collectKofia(
  apiKey: string | undefined,
  previous?: KofiaBundle
): Promise<KofiaBundle> {
  if (!apiKey) {
    return previous ?? createSeedKofiaBundle();
  }

  try {
    const endpoint = new URL(
      "https://apis.data.go.kr/1160100/service/GetStockMarketFundTrendService/getMarketFundTrend"
    );
    endpoint.searchParams.set("serviceKey", apiKey);
    endpoint.searchParams.set("resultType", "json");
    endpoint.searchParams.set("numOfRows", "1200");
    endpoint.searchParams.set("pageNo", "1");

    const res = await fetch(endpoint.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      throw new Error(`data.go.kr HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      response?: { body?: { items?: { item?: DataGoKrItem[] | DataGoKrItem } } };
    };
    const rawItems = json?.response?.body?.items?.item;
    const items = Array.isArray(rawItems)
      ? rawItems
      : rawItems
        ? [rawItems]
        : [];

    if (items.length < 2) {
      throw new Error("data.go.kr returned insufficient items");
    }

    const marginPts: TimePoint[] = [];
    const depositPts: TimePoint[] = [];
    const unsettledPts: TimePoint[] = [];
    const futuresPts: TimePoint[] = [];

    for (const row of items) {
      const ts = row.basDt ? parseYyyymmddToUtcSec(row.basDt) : null;
      if (!ts) continue;

      const marginRaw = Number(
        row.crdtTrdFncgBal ?? row.crdTrFncgBal ?? row.crdtFncgBal ?? 0
      );
      const depositRaw = Number(
        row.invrDpsgAmt ?? row.invstDpsgAmt ?? row.custDpsgAmt ?? 0
      );
      const unsettledRaw = Number(
        row.cnsgnTrdUnstlAmt ?? row.unclctAmt ?? row.cnsgUnstlAmt ?? 0
      );
      const futuresRaw = Number(
        row.futsDpsgAmt ?? row.drvDpsgAmt ?? row.exchDrvDpsgAmt ?? 0
      );

      if (marginRaw > 0) marginPts.push({ time: ts, value: toTrillionKrw(marginRaw) });
      if (depositRaw > 0) depositPts.push({ time: ts, value: toTrillionKrw(depositRaw) });
      if (unsettledRaw > 0)
        unsettledPts.push({ time: ts, value: toHundredMillionKrw(unsettledRaw) });
      if (futuresRaw > 0) futuresPts.push({ time: ts, value: toTrillionKrw(futuresRaw) });
    }

    const fallback = previous ?? createSeedKofiaBundle();
    const buildOrFallback = (
      id: "marginLoan" | "investorDeposit" | "unsettled" | "futuresDeposit",
      pts: TimePoint[],
      fb: IndicatorSeries
    ): IndicatorSeries => {
      if (pts.length < 2) return fb;
      const sorted = pts.sort((a, b) => a.time - b.time);
      const lastDate = formatKstDotDate(sorted[sorted.length - 1].time);
      return buildSeriesFromPoints(
        id,
        sorted,
        `${lastDate} 기준 · 일별 공표 자료`,
        "live",
        "공공데이터포털 금융위원회 증권시장 자금동향"
      );
    };

    return {
      marginLoan: buildOrFallback("marginLoan", marginPts, fallback.marginLoan),
      investorDeposit: buildOrFallback(
        "investorDeposit",
        depositPts,
        fallback.investorDeposit
      ),
      unsettled: buildOrFallback("unsettled", unsettledPts, fallback.unsettled),
      futuresDeposit: buildOrFallback(
        "futuresDeposit",
        futuresPts,
        fallback.futuresDeposit
      ),
    };
  } catch (err) {
    console.warn("[collector:kofia] failed, using fallback:", err);
    return previous ?? createSeedKofiaBundle();
  }
}
