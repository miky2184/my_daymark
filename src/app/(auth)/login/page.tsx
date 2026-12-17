import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/shell/language-switch";
import { I18nProvider } from "@/lib/i18n/client";
import { getI18n } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.title };
}

/** Everything that depends on the language reads the request (cookie / Accept-Language), so it streams behind Suspense. */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

function Brand() {
  return (
    <div className="relative flex items-center gap-3">
      <LogoMark size={44} />
      <span className="font-display text-2xl font-bold tracking-tight text-white">
        <span className="text-[#6f9bff]">My</span>Daymark
      </span>
    </div>
  );
}

function Glow() {
  return (
    <>
      <div className="daymark-gradient absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-30 blur-3xl" />
      <div className="daymark-gradient absolute -bottom-52 -left-32 h-[420px] w-[420px] rounded-full opacity-20 blur-3xl" />
    </>
  );
}

/** Language-neutral shell (brand only) shown while the request is read. */
function LoginFallback() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]" aria-busy>
      <aside className="relative hidden overflow-hidden bg-ink lg:flex lg:flex-col lg:p-14">
        <Glow />
        <Brand />
      </aside>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-sm flex-col items-center lg:hidden">
          <LogoMark size={72} />
          <Wordmark className="mt-4 text-3xl" />
        </div>
      </main>
    </div>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const [{ t, locale }, sp] = await Promise.all([getI18n(), searchParams]);
  const next = typeof sp.next === "string" ? sp.next : undefined;
  return (
    <I18nProvider locale={locale}>
      <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
        <aside className="relative hidden overflow-hidden bg-ink lg:flex lg:flex-col lg:justify-between lg:p-14">
          <Glow />
          <Brand />
          <div className="relative">
            <p className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-white">
              {t.auth.headline[0]}
              <br />
              {t.auth.headline[1]}
            </p>
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-[#8fb1ff]">{t.common.pillars}</p>
          </div>
          <p className="relative text-sm text-white/40">{t.auth.privacy}</p>
        </aside>

        <main className="flex flex-col items-center justify-center px-6 py-12">
          <div className="w-full max-w-sm">
            <div className="mb-10 flex flex-col items-center text-center lg:hidden">
              <LogoMark size={72} />
              <Wordmark className="mt-4 text-3xl" />
              <p className="mt-2 text-sm text-muted">{t.common.tagline}</p>
            </div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">{t.auth.welcome}</h1>
            <p className="mb-8 mt-1.5 text-sm text-muted">{t.auth.intro}</p>
            <LoginForm next={next} />
            <div className="mt-10 flex justify-center">
              <LanguageSwitch />
            </div>
          </div>
        </main>
      </div>
    </I18nProvider>
  );
}
