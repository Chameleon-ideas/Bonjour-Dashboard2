"use client";

import { useEffect, useState } from "react";
import { DEFAULT_RULES, type Rules } from "./rules";
import { api } from "./store";

/** The publishing rules, or null until they are read (the usual ones if they cannot be). */
export function useRules(): Rules | null {
  const [rules, setRules] = useState<Rules | null>(null);
  useEffect(() => {
    let live = true;
    void api<{ rules: Rules }>("GET", "/api/rules").then((r) => live && setRules(r.error ? DEFAULT_RULES : r.rules));
    return () => {
      live = false;
    };
  }, []);
  return rules;
}
