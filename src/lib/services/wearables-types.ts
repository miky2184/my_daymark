/** Shared shapes of the wearable sources (Garmin bridge, Google Health API). */
export type WearableSource = "garmin" | "google";
export type WearableErrorCode = "disabled" | "auth" | "rate_limited" | "unreachable";

export class WearableError extends Error {
  constructor(
    public source: WearableSource | null,
    public code: WearableErrorCode,
  ) {
    super(`wearables${source ? ` ${source}` : ""}: ${code}`);
  }
}

/** One source's values for a day; null = no data there yet (device not worn or not synced). */
export interface WearableDay {
  steps: number | null;
  sleepSeconds: number | null;
}
