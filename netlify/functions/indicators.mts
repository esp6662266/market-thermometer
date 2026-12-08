import type { Config, Context } from "@netlify/functions";
import { collectAllIndicators } from "./lib/collector.ts";
import { readCachedDashboard } from "./lib/storage.ts";

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get("refresh") === "1";

  const cached = await readCachedDashboard();
  const isFresh =
    cached !== null && Date.now() - cached.savedAt < CACHE_TTL_MS;

  if (!forceRefresh && isFresh && cached) {
    return Response.json(cached.payload, {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        "X-Market-Cache": "HIT",
      },
    });
  }

  const payload = await collectAllIndicators();
  return Response.json(payload, {
    headers: {
      "Cache-Control": forceRefresh
        ? "no-store"
        : "public, max-age=60, stale-while-revalidate=300",
      "X-Market-Cache": forceRefresh ? "REFRESH" : "MISS",
    },
  });
};

export const config: Config = {
  path: "/api/indicators",
  method: ["GET"],
};
