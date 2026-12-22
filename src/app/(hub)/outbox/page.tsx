"use client";

import { useEffect, useState } from "react";
import { api, useHub } from "@/lib/store";
import { btnGhost, Card, PageTitle, SubTabs } from "@/components/ui";

interface Email {
  key: string;
  kind: string;
  to: string;
  subject: string;
  mode: "outbox" | "sent" | "error";
  message: string;
  file: string;
  at: string;
}
interface Outbox {
  mode: { live: boolean; staff: string; from: string };
  lastRun: string | null;
  emails: Email[];
}

export default function OutboxPage() {
  const { t, lang } = useHub();
  const O = t.outbox;
  const [data, setData] = useState<Outbox | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    void api<Outbox>("GET", "/api/emails").then((r) => {
      if (live && !r.error) setData(r);
    });
    return () => {
      live = false;
    };
  }, [tick]);

  async function run() {
    setBusy(true);
    const r = await api<{ queued: number }>("POST", "/api/emails");
    setBusy(false);
    if (!r.error) setNote(O.queued(r.queued));
    setTick((x) => x + 1);
  }

  const when = (iso: string) =>
    new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "Z").toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <>
      <PageTitle kicker={O.kicker} title={O.title} />
      <SubTabs current="/outbox" items={[{ href: "/reports", label: t.nav.reports }, { href: "/outbox", label: t.nav.sent }]} />
      {data && (
        <Card className="mb-4 space-y-2">
          <p className={`text-sm font-semibold ${data.mode.live ? "text-warn" : ""}`}>{data.mode.live ? O.live : O.local}</p>
          <p className="text-sm text-secondary">{O.staff(data.mode.staff)}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button onClick={() => void run()} disabled={busy} className={btnGhost}>
              {busy ? O.running : O.run}
            </button>
            {data.lastRun && <span className="text-xs text-faint">{O.lastRun(when(data.lastRun))}</span>}
            {note && <span className="text-sm text-secondary">{note}</span>}
          </div>
        </Card>
      )}
      <Card>
        {!data?.emails.length ? (
          <p className="text-sm text-secondary">{O.none}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-secondary">
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3 font-medium">{O.when}</th>
                  <th className="py-2 pr-3 font-medium">{O.to}</th>
                  <th className="py-2 pr-3 font-medium">{O.subject}</th>
                  <th className="py-2 pr-3 font-medium">{O.state}</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {data.emails.map((e) => (
                  <tr key={e.key} className="border-b border-rule align-top last:border-0">
                    <td className="whitespace-nowrap py-3 pr-3 text-secondary">{when(e.at)}</td>
                    <td className="py-3 pr-3">{e.to}</td>
                    <td className="py-3 pr-3">
                      <span className="mr-2 text-xs uppercase tracking-wide text-faint">{O.kinds[e.kind] ?? e.kind}</span>
                      {e.subject}
                    </td>
                    <td className={`py-3 pr-3 ${e.mode === "error" ? "text-warn" : e.mode === "sent" ? "text-good" : ""}`}>
                      {O.modes[e.mode]}
                      {e.message && <span className="block text-xs">{e.message}</span>}
                    </td>
                    <td className="py-3">
                      {e.file && (
                        <a href={`/api/emails/file?name=${encodeURIComponent(e.file)}`} className="font-medium text-brand-2 hover:underline">
                          {O.open}
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
