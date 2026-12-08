import type { Config } from "@netlify/functions";
import { collectAllIndicators } from "./lib/collector.ts";

export default async (req: Request) => {
  let nextRun = "unknown";
  try {
    const body = (await req.json()) as { next_run?: string };
    if (body?.next_run) nextRun = body.next_run;
  } catch {
    // ignore empty body on manual trigger
  }

  const payload = await collectAllIndicators();
  console.log(
    `[collect-hourly] updated at ${payload.updatedAtKst} (next_run: ${nextRun})`
  );
};

export const config: Config = {
  // Runs every hour at :05 UTC (keeps Han River hourly readings & market indicators fresh)
  schedule: "5 * * * *",
};
