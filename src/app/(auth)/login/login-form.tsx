"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { useActionState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { login, type LoginState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const { t } = useI18n();
  return (
    <form action={action} className="space-y-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field label={t.auth.email} name="email" type="email" autoComplete="username" defaultValue={state.email} />
      <Field label={t.auth.password} name="password" type="password" autoComplete="current-password" />
      {state.error && (
        <p role="alert" className="rounded-xl bg-rose/10 px-3 py-2 text-sm text-rose">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-royal font-semibold text-white shadow-[0_12px_28px_-12px_rgb(36_99_235/0.8)] transition hover:bg-[#1f57d6] active:scale-[0.99] disabled:opacity-70"
      >
        {pending ? (
          <>
            <LoaderCircle size={18} className="animate-spin" aria-hidden />
            <span className="sr-only">{t.auth.submitting}</span>
          </>
        ) : (
          <>
            {t.auth.submit} <ArrowRight size={17} />
          </>
        )}
      </button>
    </form>
  );
}

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        required
        {...props}
        className="h-12 w-full rounded-2xl border border-line-strong bg-surface px-4 text-[15px] outline-none transition placeholder:text-subtle focus:border-royal focus:ring-4 focus:ring-royal/15"
      />
    </label>
  );
}
