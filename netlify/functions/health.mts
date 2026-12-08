import type { Config } from "@netlify/functions";
import { getEnvConfigSummary } from "./lib/collector.ts";
import { readCachedDashboard } from "./lib/storage.ts";

export default async () => {
  const cached = await readCachedDashboard();
  const env = getEnvConfigSummary();

  return Response.json(
    {
      ok: true,
      keylessMode: true,
      envConfigured: env,
      cachePresent: cached !== null,
      updatedAtKst: cached?.payload.updatedAtKst ?? null,
      sources: cached
        ? {
            marginLoan: cached.payload.indicators.marginLoan.source,
            investorDeposit: cached.payload.indicators.investorDeposit.source,
            usdKrw: cached.payload.indicators.usdKrw.source,
            us10y: cached.payload.indicators.us10y.source,
            fearGreed: cached.payload.indicators.fearGreed.source,
            vix: cached.payload.indicators.vix.source,
            usIndex:
              cached.payload.usIndex.indices[
                cached.payload.usIndex.defaultIndex
              ]?.source ?? "fallback",
            sox: cached.payload.indicators.sox.source,
            wti: cached.payload.indicators.wti.source,
            btc:
              cached.payload.btc.currencies[
                cached.payload.btc.defaultCurrency
              ]?.source ?? "fallback",
            dram:
              cached.payload.dram.variants[cached.payload.dram.defaultVariant]
                ?.source ?? "fallback",
            hanRiver:
              cached.payload.hanRiver.stations[
                cached.payload.hanRiver.defaultStation
              ]?.source ?? "fallback",
          }
        : null,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
};

export const config: Config = {
  path: "/api/health",
  method: ["GET"],
};
