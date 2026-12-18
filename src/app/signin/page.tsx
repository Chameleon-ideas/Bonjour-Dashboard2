"use client";

import { useEffect, useState } from "react";
import { SignIn } from "@/components/Newsroom";
import type { Lang } from "@/lib/i18n";
import { homeFor, type Person } from "@/lib/newsroom";

/** Only a path on this site, never another site ("//evil.example" or "https://..."). */
const safeNext = (v: string | null) => (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : null);

/** The one sign-in for the whole Hub. The proxy sends people here, with where they were going. */
export default function SignInPage() {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem("hub.lang") === "fr") setLang("fr");
    } catch {
      /* private mode: ignore */
    }
  }, []);

  function done(me: Person) {
    // A full page load: the dashboard at "/" is a static page outside the app.
    window.location.assign(safeNext(new URLSearchParams(window.location.search).get("next")) ?? homeFor(me));
  }

  return (
    <div className="hub min-h-screen px-4 py-10">
      <SignIn lang={lang} onDone={done} />
    </div>
  );
}
