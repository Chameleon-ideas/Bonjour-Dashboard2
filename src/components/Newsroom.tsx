"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import type { Lang } from "@/lib/i18n";
import { canManageStaff, canUse, type Person, type Stage } from "@/lib/newsroom";
import { NEWS_TEXT } from "@/lib/newsroomText";
import { api } from "@/lib/store";

interface News {
  me: Person;
  lang: Lang;
  t: (typeof NEWS_TEXT)["fr"];
  err: (code: string) => string;
}

const Ctx = createContext<News | null>(null);

export function useNews() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useNews outside NewsroomFrame");
  return v;
}

const STAGE_COLOUR: Record<Stage, string> = {
  draft: "bg-panel text-secondary",
  returned: "bg-warn-tint text-warn",
  submitted: "bg-[#fff4d6] text-[#6a4d00]",
  selected: "bg-[#e6eef8] text-[#0A3268]",
  checked: "bg-[#e6eef8] text-[#0A3268]",
  approved: "bg-ok-tint text-good",
};

export function StageTag({ stage }: { stage: Stage }) {
  const { t } = useNews();
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STAGE_COLOUR[stage]}`}>{t.stages[stage]}</span>;
}

export function SignIn({ lang, onDone }: { lang: Lang; onDone: (p: Person) => void }) {
  const t = NEWS_TEXT[lang];
  const [f, setF] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<Person>("POST", "/api/staff/login", f);
    setBusy(false);
    if (r.error) setError(t.errors[r.error] ?? t.errors.server);
    else onDone(r);
  }

  return (
    <div className="mx-auto mt-10 max-w-sm">
      <Card>
        <h1 className="font-display text-2xl">{t.signInTitle}</h1>
        <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
          <label className="block">
            {t.email}
            <input type="email" required autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          <label className="block">
            {t.password}
            <input type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          {error && (
            <p role="alert" className="text-warn">
              {error}
            </p>
          )}
          <button disabled={busy} className={btnPrimary}>
            {t.signIn}
          </button>
        </form>
      </Card>
    </div>
  );
}

export function NewsroomFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [lang, setLang] = useState<Lang>("en");
  // undefined: not known yet. null: nobody signed in.
  const [me, setMe] = useState<Person | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const t = NEWS_TEXT[lang];

  async function load() {
    const r = await api<{ me: Person | null }>("GET", "/api/staff/me");
    setFailed(!!r.error);
    if (!r.error) setMe(r.me);
  }

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      if (window.localStorage.getItem("hub.lang") === "fr") setLang("fr");
    } catch {
      /* private mode: ignore */
    }
    void load();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "fr" ? "fr-CA" : "en-CA";
  }, [lang]);

  function choose(l: Lang) {
    setLang(l);
    try {
      window.localStorage.setItem("hub.lang", l);
    } catch {
      /* private mode: ignore */
    }
  }

  const inPrint = path.startsWith("/print");
  const links = [
    ...(me && canUse(me, "newsroom") ? [{ href: "/newsroom", label: t.articles, on: path.startsWith("/newsroom") && !["/newsroom/team", "/newsroom/schedule"].includes(path) }] : []),
    ...(me && canUse(me, "newsroom") && me.role !== "writer" ? [{ href: "/newsroom/schedule", label: t.schedule, on: path === "/newsroom/schedule" }] : []),
    ...(me && canUse(me, "print") ? [{ href: "/print", label: t.print, on: inPrint && !path.startsWith("/print/ads") }, { href: "/print/ads", label: t.printAds, on: path.startsWith("/print/ads") }] : []),
    ...(me && canManageStaff(me) ? [{ href: "/newsroom/team", label: t.team, on: path === "/newsroom/team" }] : []),
  ];

  return (
    <div className="hub min-h-screen">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 bg-brand px-4 py-3.5 text-paper sm:px-6">
        <span className="font-display text-xl">{inPrint ? t.printTitle : t.title}</span>
        {me && (
          <nav aria-label={t.title} className="flex gap-1 text-sm">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={l.on ? "page" : undefined} className={`rounded-lg px-3 py-1.5 ${l.on ? "bg-paper font-semibold text-brand" : "text-[#d9e4de] hover:text-paper"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#d9e4de]">
          {me && canUse(me, "dashboard") && (
            // A plain link: "/" is a static page, outside the Next.js app.
            <a href="/" className="hover:text-paper">
              {t.dashboard}
            </a>
          )}
          {me && canUse(me, "ads") && (
            <Link href="/campaigns" className="hover:text-paper">
              {t.ads}
            </Link>
          )}
          <span className="inline-flex rounded-full border border-paper/40 p-0.5 text-xs font-semibold">
            {(["fr", "en"] as const).map((l) => (
              <button key={l} onClick={() => choose(l)} aria-pressed={lang === l} className={`rounded-full px-2.5 py-1 uppercase ${lang === l ? "bg-paper text-brand" : ""}`}>
                {l}
              </button>
            ))}
          </span>
          {me && (
            <>
              <Link href="/account" title={t.myPassword} className="hover:text-paper">
                {me.name} · {t.roles[me.role]}
              </Link>
              <button onClick={() => void api("POST", "/api/staff/logout").then(() => window.location.assign("/signin"))} className="underline hover:text-paper">
                {t.signOut}
              </button>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {failed ? (
          <p className="py-16 text-center">
            {t.errors.network}{" "}
            <button onClick={() => void load()} className="underline">
              {t.retry}
            </button>
          </p>
        ) : me === undefined ? (
          <p className="py-16 text-center text-secondary">{t.loading}</p>
        ) : me === null ? (
          <SignIn lang={lang} onDone={setMe} />
        ) : (
          <Ctx.Provider key={me.id} value={{ me, lang, t, err: (c) => t.errors[c] ?? t.errors.server }}>
            {children}
          </Ctx.Provider>
        )}
      </main>
    </div>
  );
}
