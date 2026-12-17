"use client";

import { useCallback, useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import { ROLES, type Person } from "@/lib/newsroom";
import { api } from "@/lib/store";

const BLANK = { name: "", email: "", role: "writer", password: "" };

export default function Team() {
  const { me, t, err } = useNews();
  const [staff, setStaff] = useState<Person[] | null>(null);
  const [f, setF] = useState(BLANK);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await api<{ staff: Person[] }>("GET", "/api/staff");
    if (r.error) setError(r.error);
    else setStaff(r.staff);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function run(call: Promise<{ error?: string }>) {
    const r = await call;
    setError(r.error ?? "");
    if (!r.error) await load();
    return !r.error;
  }

  return (
    <>
      <h1 className="mb-5 font-display text-3xl">{t.team}</h1>
      {error && (
        <p role="alert" className="mb-3 text-sm text-warn">
          {err(error)}
        </p>
      )}
      {staff && (
        <Card>
          <ul className="divide-y divide-rule text-sm">
            {staff.map((p) => (
              <li key={p.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 ${p.active ? "" : "opacity-60"}`}>
                <span className="min-w-0 flex-1 basis-60">
                  <span className="block font-semibold">
                    {p.name} {p.id === me.id && `(${t.you})`}
                  </span>
                  <span className="text-secondary">{p.email}</span>
                </span>
                <select aria-label={`${t.role}: ${p.name}`} disabled={p.id === me.id} value={p.role} onChange={(e) => void run(api("PATCH", `/api/staff/${p.id}`, { role: e.target.value }))} className={`${inputCls} w-auto!`}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t.roles[r]}
                    </option>
                  ))}
                </select>
                <span className="w-24">{p.active ? t.active : t.off}</span>
                {p.id !== me.id && (
                  <button onClick={() => void run(api("PATCH", `/api/staff/${p.id}`, { active: !p.active }))} className="w-24 text-left underline">
                    {p.active ? t.turnOff : t.turnOn}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="mt-4">
        <h2 className="font-semibold">{t.addPerson}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(api("POST", "/api/staff", f)).then((ok) => ok && setF(BLANK));
          }}
          className="mt-3 grid gap-3 text-sm sm:grid-cols-2"
        >
          <label>
            {t.name}
            <input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          <label>
            {t.email}
            <input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          <label>
            {t.role}
            <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className={`mt-1 ${inputCls}`}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.tempPassword}
            <input required type="password" minLength={10} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={`mt-1 ${inputCls}`} />
          </label>
          <div>
            <button className={btnPrimary}>{t.addPerson}</button>
          </div>
        </form>
      </Card>
    </>
  );
}
