"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import type { Lang } from "@/lib/i18n";
import type { Person, Stage } from "@/lib/newsroom";
import { HubTabs } from "@/components/HubTabs";
import { Sidebar } from "@/components/Sidebar";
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
  approved: "bg-ok-tint text-good",
  rejected: "bg-[#efe9e9] text-[#7a1f1f] line-through decoration-1",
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

export function NewsroomFrame({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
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

  return (
    <div className="hub min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <Sidebar me={me ?? null} lang={lang} setLang={choose} />
      <main className={`w-full ${wide ? "max-w-[1500px]" : "max-w-6xl"} px-4 py-6 sm:px-6 lg:px-9 lg:pt-7`}>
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
            <HubTabs me={me} lang={lang} />
            {children}
          </Ctx.Provider>
        )}
      </main>
    </div>
  );
}
