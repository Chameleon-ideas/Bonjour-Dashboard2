"use client";

import { useEffect, useState } from "react";
import type { Person } from "@/lib/newsroom";
import { HubTabs } from "@/components/HubTabs";
import { Sidebar } from "@/components/Sidebar";
import { api, useHub } from "@/lib/store";

// Frame of the advertising pages: the shared menu, then the page. The figures page ("/") is static, in public/.
export function Shell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang, data, loadError, refresh } = useHub();
  const [me, setMe] = useState<Person | null>(null);
  useEffect(() => {
    void api<{ me: Person | null }>("GET", "/api/staff/me").then((r) => setMe(r.me ?? null));
  }, []);


  return (
    <div className="hub min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)] print:block">
      <Sidebar me={me} lang={lang} setLang={setLang} />

      <div className="flex min-w-0 flex-col px-4 py-6 sm:px-6 lg:px-9 lg:pb-10 lg:pt-7 print:p-0">
        <main className="flex-1">
          <HubTabs me={me} lang={lang} />
          {data ? (
            children
          ) : loadError ? (
            <div className="rounded-xl bg-paper p-6 text-center">
              <p className="text-secondary">{t.common.loadError}</p>
              <button onClick={() => void refresh()} className="mt-3 rounded-full bg-ink px-5 py-2 text-sm font-semibold text-paper">
                {t.common.retry}
              </button>
            </div>
          ) : (
            <p className="py-16 text-center text-secondary">{t.common.loading}</p>
          )}
        </main>
        {t.prototype && <footer className="no-print mt-8 text-xs text-secondary">{t.prototype}</footer>}
      </div>
    </div>
  );
}
