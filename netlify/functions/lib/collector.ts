import type { DashboardPayload } from "../../../src/types/indicators.ts";
import { collectDram } from "./collectors/dram.ts";
import { collectFearGreed } from "./collectors/fearGreed.ts";
import { collectHanRiver } from "./collectors/hanRiver.ts";
import { collectKofia } from "./collectors/kofia.ts";
import { collectVix } from "./collectors/vix.ts";
import { createSeedDashboard, formatKstDateTime } from "./seedData.ts";
import { readCachedDashboard, writeCachedDashboard } from "./storage.ts";

function getEnv(name: string): string | undefined {
  try {
    if (typeof Netlify !== "undefined" && Netlify?.env?.get) {
      return Netlify.env.get(name) || undefined;
    }
  } catch {
    // ignore outside Netlify runtime
  }
  return process.env[name] || undefined;
}

export async function collectAllIndicators(): Promise<DashboardPayload> {
  const cached = await readCachedDashboard();
  const prev = cached?.payload ?? createSeedDashboard();

  const dataGoKrKey = getEnv("DATA_GO_KR_API_KEY");
  const seoulApiKey = getEnv("SEOUL_OPEN_API_KEY");
  const fredApiKey = getEnv("FRED_API_KEY");
  const dramFeedUrl = getEnv("DRAM_DATA_URL");

  const [kofiaRes, fearGreedRes, vixRes, dramRes, hanRiverRes] =
    await Promise.allSettled([
      collectKofia(dataGoKrKey, {
        marginLoan: prev.indicators.marginLoan,
        investorDeposit: prev.indicators.investorDeposit,
        unsettled: prev.indicators.unsettled,
        futuresDeposit: prev.indicators.futuresDeposit,
      }),
      collectFearGreed(prev.indicators.fearGreed),
      collectVix(fredApiKey, prev.indicators.vix),
      collectDram(dramFeedUrl, prev.dram),
      collectHanRiver(seoulApiKey, prev.hanRiver),
    ]);

  const kofia =
    kofiaRes.status === "fulfilled"
      ? kofiaRes.value
      : {
          marginLoan: prev.indicators.marginLoan,
          investorDeposit: prev.indicators.investorDeposit,
          unsettled: prev.indicators.unsettled,
          futuresDeposit: prev.indicators.futuresDeposit,
        };

  const now = new Date();
  const payload: DashboardPayload = {
    updatedAt: now.toISOString(),
    updatedAtKst: formatKstDateTime(now),
    indicators: {
      ...kofia,
      fearGreed:
        fearGreedRes.status === "fulfilled"
          ? fearGreedRes.value
          : prev.indicators.fearGreed,
      vix: vixRes.status === "fulfilled" ? vixRes.value : prev.indicators.vix,
    },
    dram: dramRes.status === "fulfilled" ? dramRes.value : prev.dram,
    hanRiver:
      hanRiverRes.status === "fulfilled" ? hanRiverRes.value : prev.hanRiver,
  };

  await writeCachedDashboard(payload);
  return payload;
}

export function getEnvConfigSummary() {
  return {
    DATA_GO_KR_API_KEY: Boolean(getEnv("DATA_GO_KR_API_KEY")),
    SEOUL_OPEN_API_KEY: Boolean(getEnv("SEOUL_OPEN_API_KEY")),
    FRED_API_KEY: Boolean(getEnv("FRED_API_KEY")),
    DRAM_DATA_URL: Boolean(getEnv("DRAM_DATA_URL")),
  };
}
