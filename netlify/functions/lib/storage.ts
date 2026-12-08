import { getStore } from "@netlify/blobs";
import type { DashboardPayload } from "../../../src/types/indicators.ts";

const STORE_NAME = "market-thermometer";
const PAYLOAD_KEY = "dashboard-latest-v3";

let memoryFallback: { payload: DashboardPayload; savedAt: number } | null = null;

function getBlobStore() {
  try {
    return getStore(STORE_NAME);
  } catch {
    return null;
  }
}

export async function readCachedDashboard(): Promise<{
  payload: DashboardPayload;
  savedAt: number;
} | null> {
  const store = getBlobStore();
  if (store) {
    try {
      const entry = await store.getWithMetadata(PAYLOAD_KEY, { type: "json" });
      if (entry !== null && entry.data) {
        const savedAt =
          typeof entry.metadata?.savedAt === "number"
            ? entry.metadata.savedAt
            : Date.now();
        return {
          payload: entry.data as DashboardPayload,
          savedAt,
        };
      }
    } catch (err) {
      console.warn("[storage] Blobs read failed, falling back to memory:", err);
    }
  }
  return memoryFallback;
}

export async function writeCachedDashboard(
  payload: DashboardPayload
): Promise<void> {
  const savedAt = Date.now();
  memoryFallback = { payload, savedAt };

  const store = getBlobStore();
  if (store) {
    try {
      await store.setJSON(PAYLOAD_KEY, payload, {
        metadata: { savedAt },
      });
    } catch (err) {
      console.warn("[storage] Blobs write failed:", err);
    }
  }
}
