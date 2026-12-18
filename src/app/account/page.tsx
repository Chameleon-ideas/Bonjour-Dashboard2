"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import type { Lang } from "@/lib/i18n";
import { homeFor, type Person } from "@/lib/newsroom";
import { NEWS_TEXT } from "@/lib/newsroomText";
import { api } from "@/lib/store";

/** Changing one's own password. Open to every signed-in person. */
export default function Account() {
  const [lang, setLang] = useState<Lang>("en");
  const [me, setMe] = useState<Person | null>(null);
  const [f, setF] = useState({ current: "", password: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const t = NEWS_TEXT[lang];

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem("hub.lang") === "fr") setLang("fr");
    } catch {
      /* private mode: ignore */
    }
    void api<{ me: Person | null }>("GET", "/api/staff/me").then((r) => setMe(r.me ?? null));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api("POST", "/api/staff/password", f);
    setBusy(false);
    setMsg(r.error ? { ok: false, text: t.errors[r.error] ?? t.errors.server } : { ok: true, text: t.changed });
    if (!r.error) setF({ current: "", password: "" });
  }

  return (
    <div className="hub min-h-screen px-4 py-10">
      <div className="mx-auto max-w-sm">
        {me && (
          <Link href={homeFor(me)} className="text-sm text-secondary hover:underline">
            ← {me.name} · {t.roles[me.role]}
          </Link>
        )}
        <Card className="mt-2">
          <h1 className="font-display text-2xl">{t.myPassword}</h1>
          <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
            <label className="block">
              {t.currentPassword}
              <input type="password" required autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} className={`mt-1 ${inputCls}`} />
            </label>
            <label className="block">
              {t.newPassword}
              <input type="password" required minLength={10} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={`mt-1 ${inputCls}`} />
            </label>
            {msg && (
              <p role="status" className={msg.ok ? "text-good" : "text-warn"}>
                {msg.text}
              </p>
            )}
            <button disabled={busy} className={btnPrimary}>
              {t.change}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
