"use client";

import { useState } from "react";
import { useNews } from "@/components/Newsroom";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import { api } from "@/lib/store";

/** Changing one's own password. Open to every signed-in person, inside the usual menu. */
export default function Account() {
  const { me, t } = useNews();
  const [f, setF] = useState({ current: "", password: "", again: "" });
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password !== f.again) return setMsg({ ok: false, text: t.errors.mismatch });
    setBusy(true);
    const r = await api("POST", "/api/staff/password", { current: f.current, password: f.password });
    setBusy(false);
    setMsg(r.error ? { ok: false, text: t.errors[r.error] ?? t.errors.server } : { ok: true, text: t.changed });
    if (!r.error) setF({ current: "", password: "", again: "" });
  }

  const type = show ? "text" : "password";
  return (
    <div className="max-w-sm">
      <h1 className="font-display text-3xl">{t.myPassword}</h1>
      <p className="mt-1 text-sm text-secondary">
        {me.name} · {t.roles[me.role]}
      </p>
      <Card className="mt-4">
        <form onSubmit={submit} className="space-y-3 text-sm">
          <label className="block">
            {t.currentPassword}
            <input type={type} required autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          <label className="block">
            {t.newPassword}
            <input type={type} required minLength={10} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          <label className="block">
            {t.confirmPassword}
            <input type={type} required minLength={10} autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} className={`mt-1 ${inputCls}`} />
            {f.again && f.again !== f.password && <span className="mt-1 block text-xs text-warn">{t.errors.mismatch}</span>}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t.showPasswords}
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
  );
}
