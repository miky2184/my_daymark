import { z } from "zod";

export const entrySchema = z.object({
  id: z.string().uuid(),
  habitId: z.string().uuid(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occurredAt: z.string().datetime({ offset: true }),
  kind: z.enum(["add", "set", "check", "slot", "kept", "violated", "clear"]),
  value: z.number().finite().min(-1_000_000).max(1_000_000).nullable().optional(),
  slotKey: z.string().max(40).nullable().optional(),
});

export const syncRequestSchema = z.object({
  deviceId: z.string().min(8).max(64),
  entries: z.array(entrySchema).min(1).max(500),
});

export type SyncRequest = z.infer<typeof syncRequestSchema>;
