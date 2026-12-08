import type { IndicatorSeries, TimePoint } from "../../../../src/types/indicators.ts";
import {
  buildSeriesFromPoints,
  createSeedKofiaBundle,
  formatKstDotDate,
} from "../seedData.ts";

export interface KofiaBundle {
  marginLoan: IndicatorSeries;
  investorDeposit: IndicatorSeries;
}

interface NaverDepositRow {
  bizdate?: string; // YYYYMMDD
  customerDeposit?: string; // 억원
  customerDepositDiff?: string;
  creditLoan?: string; // 억원
  creditLoanDiff?: string;
}

function parseYyyymmddToUtcSec(yyyymmdd: string): number | null {
  if (!/^\d{8}$/.test(yyyymmdd)) return null;
  const y = Number(yyyymmdd.slice(0, 4));
  const m = Number(yyyymmdd.slice(4, 6)) - 1;
  const d = Number(yyyymmdd.slice(6, 8));
  return Math.floor(Date.UTC(y, m, d) / 1000);
}

/**
 * Fetches 빚투(신용잔고) & 투자자예탁금 directly from Naver Stock public JSON endpoint.
 * Zero API key required; fetches 8 pages x 100 rows (~3+ years of daily KOFIA data).
 */
export async function collectKofia(
  previous?: KofiaBundle
): Promise<KofiaBundle> {
  try {
    const pageIndices = [0, 1, 2, 3, 4, 5, 6, 7];
    const responses = await Promise.allSettled(
      pageIndices.map(async (startIdx) => {
        const url = `https://stock.naver.com/api/domestic/market/trendDeposit?startIdx=${startIdx}&pageSize=100`;
        const res = await fetch(url, {
          signal: AbortSignal.timeout(7000),
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            Accept: "application/json",
            Referer: "https://finance.naver.com/sise/sise_deposit.naver",
          },
        });
        if (!res.ok) throw new Error(`Naver deposit HTTP ${res.status}`);
        const json = (await res.json()) as { content?: NaverDepositRow[] };
        return json.content ?? [];
      })
    );

    const marginMap = new Map<number, number>();
    const depositMap = new Map<number, number>();

    for (const r of responses) {
      if (r.status !== "fulfilled") continue;
      for (const row of r.value) {
        const ts = row.bizdate ? parseYyyymmddToUtcSec(row.bizdate) : null;
        if (ts === null) continue;

        const creditEok = Number(row.creditLoan);
        const depositEok = Number(row.customerDeposit);

        if (Number.isFinite(creditEok) && creditEok > 0) {
          // 억원 -> 조원
          marginMap.set(ts, Number((creditEok / 10000).toFixed(4)));
        }
        if (Number.isFinite(depositEok) && depositEok > 0) {
          // 억원 -> 조원
          depositMap.set(ts, Number((depositEok / 10000).toFixed(4)));
        }
      }
    }

    const marginPts: TimePoint[] = Array.from(marginMap.entries())
      .map(([time, value]) => ({ time, value }))
      .sort((a, b) => a.time - b.time);

    const depositPts: TimePoint[] = Array.from(depositMap.entries())
      .map(([time, value]) => ({ time, value }))
      .sort((a, b) => a.time - b.time);

    if (marginPts.length < 10 || depositPts.length < 10) {
      throw new Error("Naver deposit returned insufficient rows");
    }

    const marginDate = formatKstDotDate(marginPts[marginPts.length - 1].time);
    const depositDate = formatKstDotDate(depositPts[depositPts.length - 1].time);

    return {
      marginLoan: buildSeriesFromPoints(
        "marginLoan",
        marginPts,
        `${marginDate} 기준 · 일별 공표 자료`,
        "live",
        "네이버 금융 증시자금동향 (금융투자협회)"
      ),
      investorDeposit: buildSeriesFromPoints(
        "investorDeposit",
        depositPts,
        `${depositDate} 기준 · 일별 공표 자료`,
        "live",
        "네이버 금융 증시자금동향 (금융투자협회)"
      ),
    };
  } catch (err) {
    console.warn("[collector:kofia] Naver deposit failed, using fallback:", err);
    return previous ?? createSeedKofiaBundle();
  }
}
