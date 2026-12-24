"use client";

import { useCallback, useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import { canManagePerson, rolesToGive, type Person, type Role, canManageStaff } from "@/lib/newsroom";
import { api } from "@/lib/store";

const BLANK = { name: "", email: "", role: "writer", password: "" };

export default function Team() {
  const { me, t, err } = useNews();
  const [staff, setStaff] = useState<Person[] | null>(null);
  const [f, setF] = useState(BLANK);
  const [error, setError] = useState("");
  const [resetting, setResetting] = useState<{ id: string; password: string } | null>(null);
  const [notice, setNotice] = useState("");
  const giveable = rolesToGive(me);

  const load = useCallback(async () => {
    const r = await api<{ staff: Person[] }>("GET", "/api/staff");
    if (r.error) setError(r.error);
    else setStaff(r.staff);
  }, []);
  const manager = canManageStaff(me);
  useEffect(() => {
    // Only those who manage the team see it; anyone else goes back to Home instead of a half-empty page
    if (!manager) return void window.location.replace("/home");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, manager]);

  async function run(call: Promise<{ error?: string }>) {
    const r = await call;
    setError(r.error ?? "");
    setNotice("");
    if (!r.error) await load();
    return !r.error;
  }

  if (!manager) return null;
  return (
    <>
      <h1 className="mb-5 font-display text-3xl">{t.team}</h1>
      {error && (
        <p role="alert" className="mb-3 text-sm text-warn">
          {err(error)}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-3 text-sm text-good">
          {notice}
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
                {canManagePerson(me, p) ? (
                  <select aria-label={`${t.role}: ${p.name}`} value={p.role} onChange={(e) => void run(api("PATCH", `/api/staff/${p.id}`, { role: e.target.value }))} className={`${inputCls} w-36!`}>
                    {giveable.map((r) => (
                      <option key={r} value={r}>
                        {t.roles[r]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="w-36 px-3">{t.roles[p.role]}</span>
                )}
                <span className="w-24">{p.active ? t.active : t.off}</span>
                {canManagePerson(me, p) ? (
                  <span className="flex gap-4">
                    <button onClick={() => void run(api("PATCH", `/api/staff/${p.id}`, { active: !p.active }))} className="underline">
                      {p.active ? t.turnOff : t.turnOn}
                    </button>
                    <button onClick={() => setResetting(resetting?.id === p.id ? null : { id: p.id, password: "" })} className="underline">
                      {t.newPasswordFor}
                    </button>
                  </span>
                ) : (
                  <span className="text-xs text-secondary">{p.id === me.id ? "" : t.ownerOnly}</span>
                )}
                {resetting?.id === p.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(api("PATCH", `/api/staff/${p.id}`, { password: resetting.password })).then((ok) => {
                        if (!ok) return;
                        setResetting(null);
                        setNotice(t.passwordSet(p.name));
                      });
                    }}
                    className="flex w-full flex-wrap items-center gap-2"
                  >
                    <input required type="password" minLength={10} autoComplete="new-password" aria-label={t.tempPassword} placeholder={t.tempPassword} value={resetting.password} onChange={(e) => setResetting({ id: p.id, password: e.target.value })} className={`${inputCls} w-72!`} />
                    <button className={btnPrimary}>{t.change}</button>
                  </form>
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
              {giveable.map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-secondary">{t.roleDoes[f.role as Role]}</span>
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
