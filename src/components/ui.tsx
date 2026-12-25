"use client";

import { surface, SURFACES, type Status, type SurfaceId } from "@/lib/data";
import Link from "next/link";
import { useState } from "react";
import { useHub, type Scope } from "@/lib/store";

/** Page heading. `filter` adds the paper filter, on pages whose numbers follow it. */
export function PageTitle({ kicker, title, children, filter }: { kicker: string; title: string; children?: React.ReactNode; filter?: boolean }) {
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.09em] text-brand-2">{kicker}</p>
          <h1 className="mt-1 font-display text-3xl leading-[1.1] sm:text-[38px]">{title}</h1>
        </div>
        {children}
      </div>
      {filter && <PaperFilter />}
    </>
  );
}

/** Two pages inside one tab (Inventory and its slot settings, Reports and the emails sent): a small switch under the title. */
export function SubTabs({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav className="mb-5 inline-flex rounded-full border border-chip p-0.5 text-sm" aria-label="Sections">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.href === current ? "page" : undefined} className={`rounded-full px-4 py-1.5 font-medium ${i.href === current ? "bg-ink text-paper" : "text-secondary hover:text-ink"}`}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

function PaperFilter() {
  const { t, scope, setScope } = useHub();
  return (
    <div className="no-print mb-5 rounded-xl bg-paper px-4 py-3.5">
      <label className="inline-flex flex-col gap-1 text-[11.5px] font-medium uppercase tracking-[0.05em] text-secondary">
        {t.scope.label}
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as Scope)}
          className="min-w-[230px] rounded-lg border border-divider bg-white px-2.5 py-2 text-sm font-normal normal-case tracking-normal text-ink"
        >
          <option value="all">{t.scope.all}</option>
          {SURFACES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-xl bg-paper p-5 ${className}`}>{children}</section>;
}

/** One headline number. `note` is the small line under it. */
export function Kpi({ label, value, note, className = "" }: { label: string; value: string; note?: React.ReactNode; className?: string }) {
  return (
    <Card className={`border-t-[3px] border-brand-2 ${className}`}>
      <p className="text-[12.5px] text-secondary">{label}</p>
      <p className="tabular mt-1.5 text-[30px] font-semibold leading-tight tracking-[-0.01em]">{value}</p>
      {note && <div className="mt-1.5 text-[12.5px] text-secondary">{note}</div>}
    </Card>
  );
}

export function StatusText({ s }: { s: Status }) {
  const { t } = useHub();
  const color = {
    booked: "bg-[#e6edf6] text-[#1f4470]",
    live: "bg-ok-tint text-good",
    renewSoon: "bg-[#fff4d6] text-[#6a4d00]",
    ended: "bg-panel text-secondary",
  }[s];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${color}`}>{t.status[s]}</span>;
}

export function Where({ ids }: { ids: SurfaceId[] }) {
  const { t } = useHub();
  const web = ids.filter((i) => i !== "app");
  const app = ids.includes("app");
  const label = web.length === 5 ? t.scope.allPapers : web.map((i) => surface(i).name).join(", ");
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {web.length < 5 &&
        web.map((i) => <span key={i} className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: surface(i).accent }} />)}
      <span>
        {label}
        {app ? (label ? " + app" : "App") : ""}
      </span>
    </span>
  );
}

export function Chip({
  on,
  onClick,
  children,
  color,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      style={on && color ? { background: color, borderColor: color } : undefined}
      className={`rounded-full border px-4 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        on ? "border-ink bg-ink text-paper" : "border-chip bg-paper text-ink hover:border-secondary"
      }`}
    >
      {children}
    </button>
  );
}

export function Delta({ now, prev, label }: { now: number; prev: number; label: string }) {
  if (!prev) return <span>—</span>;
  const pct = Math.round(((now - prev) / prev) * 100);
  return (
    <>
      <span className={`font-semibold ${pct >= 0 ? "text-good" : "text-warn"}`}>
        {pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%
      </span>{" "}
      {label}
    </>
  );
}

/** Hub data, guaranteed loaded: Shell only renders pages once it has arrived. */
export function useData() {
  const { data } = useHub();
  if (!data) throw new Error("useData before load");
  return data;
}

/** A small turning circle: something is on its way. The words beside it say what. */
export function Spinner({ className = "size-4" }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

export const inputCls = "w-full rounded-lg border border-chip bg-paper px-3 py-2 text-sm";
export const btnPrimary = "rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-brand disabled:opacity-40";
export const btnGhost = "rounded-full border border-ink px-5 py-2.5 text-sm font-semibold hover:bg-panel disabled:opacity-40";
export const btnDanger = "rounded-full border border-warn px-4 py-2 text-sm font-semibold text-warn hover:bg-warn-tint disabled:opacity-40";

/** Delete button that asks once more inline instead of a browser dialog. */
export function DeleteButton({ onConfirm, small }: { onConfirm: () => void | Promise<void>; small?: boolean }) {
  const { t } = useHub();
  const [armed, setArmed] = useState(false);
  const cls = small ? "text-sm font-medium text-warn hover:underline" : btnDanger;
  return armed ? (
    <span className="inline-flex items-center gap-3">
      <button onClick={() => void onConfirm()} className={cls}>
        {t.common.confirmDelete}
      </button>
      <button onClick={() => setArmed(false)} className="text-sm text-secondary hover:underline">
        {t.common.cancel}
      </button>
    </span>
  ) : (
    <button onClick={() => setArmed(true)} className={cls}>
      {t.common.delete}
    </button>
  );
}
