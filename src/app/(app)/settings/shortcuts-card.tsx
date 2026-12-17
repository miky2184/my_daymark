"use client";

import { Check, Copy, KeyRound, Trash2 } from "lucide-react";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { useAppStore } from "@/lib/client/store";
import type { Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";
import { createShortcutToken, revokeShortcutToken } from "./actions";

const noop = () => () => {};

export interface ShortcutToken {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

const input = "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15";
const pill = "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition disabled:opacity-60";
const code = "block min-w-0 flex-1 truncate rounded-lg bg-surface-2 px-2.5 py-1.5 font-mono text-xs";

function CopyButton({ value, label, text }: { value: string; label: string; text?: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${t.shortcuts.copy} ${label}`}
      onClick={async () => {
        await navigator.clipboard.writeText(value).catch(() => undefined);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-xs font-medium text-muted hover:text-text"
    >
      {done ? <Check size={13} /> : <Copy size={13} />}
      {done ? t.shortcuts.copied : (text ?? t.shortcuts.copy)}
    </button>
  );
}

/** The JSON body and a plain description of what a call does, per habit type. */
function recipe(h: Habit, s: Messages["shortcuts"], fmt: (n: number) => string) {
  if (h.slots?.length && (h.type === "counter" || h.type === "checklist"))
    return { body: { habit: h.id }, effect: s.effect.slot(h.slots.map((x) => x.key).join(", ")) };
  if (h.type === "quantity" && h.visual === "moon_sleep") return { body: { habit: h.id, amount: 8 }, effect: s.effect.sleep };
  if (h.type === "quantity" || h.type === "duration" || h.type === "counter") {
    const amount = h.quickAdds?.[0] ?? 1;
    return { body: { habit: h.id, amount }, effect: s.effect.add(`${fmt(amount)} ${h.unit}`.trim()) };
  }
  if (h.type === "avoidance") return { body: { habit: h.id }, effect: s.effect.avoidance };
  return { body: { habit: h.id }, effect: s.effect.check };
}

export function ShortcutsCard({ tokens }: { tokens: ShortcutToken[] }) {
  const { t, f } = useI18n();
  const s = t.shortcuts;
  const { state } = useAppStore();
  const habits = state.habits.filter((h) => h.status === "active");
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const url = `${origin}/api/log`;

  return (
    <Card className="p-5 sm:p-6 xl:col-span-2">
      <CardHeader title={s.title} subtitle={s.subtitle} />

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <section>
          <h3 className="text-sm font-semibold">{s.tokens}</h3>
          <p className="mt-1 text-xs text-muted">{s.tokensHint}</p>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await createShortcutToken(name);
                setError(r.error ?? null);
                setCreated(r.token ?? null);
                if (r.token) setName("");
              });
            }}
          >
            <input className={input} value={name} maxLength={40} required placeholder={s.tokenNamePlaceholder} aria-label={s.tokenName} onChange={(e) => setName(e.target.value)} />
            <button disabled={pending} className={cn(pill, "shrink-0 bg-royal text-white hover:bg-[#1f57d6]")}>
              <KeyRound size={15} /> {s.create}
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-rose">{error}</p>}
          {created && (
            <div className="mt-3 rounded-2xl border border-amber/40 bg-amber/10 p-3">
              <p className="text-xs font-semibold">{s.createdNote}</p>
              <div className="mt-2 flex items-center gap-2">
                <code className={code}>{created}</code>
                <CopyButton value={created} label="token" />
              </div>
            </div>
          )}
          <ul className="mt-3 divide-y divide-line">
            {tokens.length === 0 && <li className="py-3 text-sm text-muted">{s.none}</li>}
            {tokens.map((tok) => (
              <li key={tok.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{tok.name}</p>
                  <p className="text-xs text-muted">{tok.lastUsedAt ? s.lastUsed(f.dateTime(tok.lastUsedAt)) : s.neverUsed}</p>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => start(() => revokeShortcutToken(tok.id))}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-rose"
                >
                  <Trash2 size={13} /> {s.revoke}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="text-sm font-semibold">{s.howTo}</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-muted marker:font-semibold marker:text-text">
            {s.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <dl className="mt-4 space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <dt className="w-24 shrink-0 font-semibold text-muted">{s.address}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-2">
                <code className={code}>{url}</code>
                <CopyButton value={url} label={s.address} />
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="w-24 shrink-0 font-semibold text-muted">{s.header}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-2">
                <code className={code}>Authorization: Bearer dmk_…</code>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {habits.length > 0 && (
        <section className="mt-6">
          <h3 className="text-sm font-semibold">{s.habitsTitle}</h3>
          <p className="mt-1 text-xs text-muted">{s.habitsHint}</p>
          <ul className="mt-3 divide-y divide-line">
            {habits.map((h) => {
              const r = recipe(h, s, (n) => f.number(n));
              const json = JSON.stringify(r.body);
              return (
                <li key={h.id} className="grid gap-2 py-3 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4">
                  <p className="truncate text-sm font-medium">{h.name}</p>
                  <div className="flex min-w-0 items-center gap-2">
                    <code className={code} title={json}>
                      {json}
                    </code>
                    <CopyButton value={h.id} label={`id ${h.name}`} text={s.copyId} />
                  </div>
                  <p className="text-xs text-muted">{r.effect}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Card>
  );
}
