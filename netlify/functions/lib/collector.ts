import type { DashboardPayload } from "../../../src/types/indicators.ts";
import { collectDram } from "./collectors/dram.ts";
import { collectFearGreed } from "./collectors/fearGreed.ts";
import { collectHanRiver } from "./collectors/hanRiver.ts";
import { collectKofia } from "./collectors/kofia.ts";
import {
  collectUs10y,
  collectUsIndex,
  collectUsdKrw,
  collectWti,
} from "./collectors/macro.ts";
import { collectBtc, collectSox } from "./collectors/markets.ts";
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

  const seoulApiKey = getEnv("SEOUL_OPEN_API_KEY");
  const fredApiKey = getEnv("FRED_API_KEY");

  const [
    kofiaRes,
    usdKrwRes,
    us10yRes,
    fearGreedRes,
    vixRes,
    usIndexRes,
    soxRes,
    wtiRes,
    btcRes,
    dramRes,
    hanRiverRes,
  ] = await Promise.allSettled([
    collectKofia({
      marginLoan: prev.indicators.marginLoan,
      investorDeposit: prev.indicators.investorDeposit,
    }),
    collectUsdKrw(prev.indicators.usdKrw),
    collectUs10y(prev.indicators.us10y),
    collectFearGreed(prev.indicators.fearGreed),
    collectVix(fredApiKey, prev.indicators.vix),
    collectUsIndex(prev.usIndex),
    collectSox(prev.indicators.sox),
    collectWti(prev.indicators.wti),
    collectBtc(prev.btc),
    collectDram(prev.dram),
    collectHanRiver(seoulApiKey, prev.hanRiver),
  ]);

  const kofia =
    kofiaRes.status === "fulfilled"
      ? kofiaRes.value
      : {
          marginLoan: prev.indicators.marginLoan,
          investorDeposit: prev.indicators.investorDeposit,
        };

  const now = new Date();
  const payload: DashboardPayload = {
    updatedAt: now.toISOString(),
    updatedAtKst: formatKstDateTime(now),
    indicators: {
      ...kofia,
      usdKrw:
        usdKrwRes.status === "fulfilled"
          ? usdKrwRes.value
          : prev.indicators.usdKrw,
      us10y:
        us10yRes.status === "fulfilled"
          ? us10yRes.value
          : prev.indicators.us10y,
      fearGreed:
        fearGreedRes.status === "fulfilled"
          ? fearGreedRes.value
          : prev.indicators.fearGreed,
      vix: vixRes.status === "fulfilled" ? vixRes.value : prev.indicators.vix,
      sox: soxRes.status === "fulfilled" ? soxRes.value : prev.indicators.sox,
      wti: wtiRes.status === "fulfilled" ? wtiRes.value : prev.indicators.wti,
    },
    usIndex:
      usIndexRes.status === "fulfilled" ? usIndexRes.value : prev.usIndex,
    btc: btcRes.status === "fulfilled" ? btcRes.value : prev.btc,
    dram: dramRes.status === "fulfilled" ? dramRes.value : prev.dram,
    hanRiver:
      hanRiverRes.status === "fulfilled" ? hanRiverRes.value : prev.hanRiver,
  };

  await writeCachedDashboard(payload);
  return payload;
}

export function getEnvConfigSummary() {
  return {
    SEOUL_OPEN_API_KEY: Boolean(getEnv("SEOUL_OPEN_API_KEY")),
    FRED_API_KEY: Boolean(getEnv("FRED_API_KEY")),
  };
}
