"use client";

import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/AdPreview";
import { PaperLogo } from "@/components/PaperLogo";
import { btnGhost } from "@/components/ui";
import { captionOf, textBlocks } from "@/lib/articleText";
import { surface, SURFACES, type PaperId } from "@/lib/data";
import type { Article } from "@/lib/newsroom";
import { longDay, today } from "@/components/printUi";
import { printPaper } from "@/lib/print";

// How the article will look to readers, before it is out: the newspapers' article page (measured on Bonjour Ontario's, one
// design for the five), the app's article screen, and the story as set in the newspaper. Uses what is typed, saved or not.

const T = {
  fr: {
    open: "Voir l'aperçu", title: "Aperçu de l'article", close: "Fermer", web: "Site web", app: "App mobile", print: "Journal imprimé", untitled: "Sans titre", empty: "Le texte paraîtra ici.",
    note: { web: "Comme sur un ordinateur. Le résumé paraît dans les listes d'articles, pas ici.", app: "Comme sur un téléphone : faites défiler l'écran.", print: "Le style du journal. La vraie mise en page (taille, colonnes, photo) se fait dans Impression." },
    letter: "Abonnez-vous à notre liste d'envoi",
  },
  en: {
    open: "See the preview", title: "Article preview", close: "Close", web: "Website", app: "Mobile app", print: "Printed newspaper", untitled: "Untitled", empty: "The text will appear here.",
    note: { web: "As on a computer. The summary appears in the lists of articles, not here.", app: "As on a phone: scroll inside the screen.", print: "The newspaper's style. The real layout (size, columns, photo) is made in Print." },
    letter: "Abonnez-vous à notre liste d'envoi",
  },
};
type View = "web" | "app" | "print";
type Props = { a: Article; paper: PaperId; empty: string; untitled: string };
const SERIF = "Georgia, 'Times New Roman', serif";
const src = (file: string) => `/api/newsroom/media/${encodeURIComponent(file)}`;

function Text({ body, empty, sub }: { body: string; empty: string; sub: React.CSSProperties }) {
  const blocks = textBlocks(body);
  if (!blocks.length) return <p style={{ opacity: 0.5 }}>{empty}</p>;
  return blocks.map((b, k) =>
    b.sub ? (
      <h4 key={k} style={sub}>{b.text}</h4>
    ) : (
      <p key={k}>
        {b.lines.map((x, n) => (
          <span key={n}>
            {n > 0 && <br />}
            {x}
          </span>
        ))}
      </p>
    ),
  );
}
/** The other photos come after the text, with their captions, as they are sent. */
const More = ({ a, className }: { a: Article; className: string }) =>
  a.media.slice(1).map((m) => (
    <figure key={m.file} className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(m.file)} alt="" className="w-full" />
      {captionOf(m) && <figcaption style={{ fontSize: "0.85em", opacity: 0.7 }}>{captionOf(m)}</figcaption>}
    </figure>
  ));

/** Drawn at the site's own width (1326 px of it), then made to fit: 1em is one of its pixels. */
function Website({ a, paper, empty, untitled }: Props) {
  const [first] = a.media, day = new Date(`${a.webDate || a.planned || today()}T12:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
  const em = (n: number) => `${n}em`;
  return (
    <div className="overflow-hidden rounded-lg border border-rule bg-white" style={{ containerType: "inline-size" }} lang="fr">
      <SiteHeader paper={paper} />
      <div style={{ fontSize: "calc(100cqw / 1326)", color: "#14130f" }}>
        <div style={{ padding: `${em(40)} ${em(39)} ${em(60)}` }}>
          {a.category && (
            <div style={{ marginBottom: em(16) }}>
              <span style={{ display: "inline-block", background: "#97cd5c", color: "#fff" }}>
                <span style={{ display: "block", fontSize: em(13), fontWeight: 600, padding: "0.4em 0.8em" }}>- {a.category}</span>
              </span>
            </div>
          )}
          <h3 style={{ fontSize: em(40), lineHeight: 1.25, fontWeight: 700, fontFamily: SERIF, maxWidth: "24em" }}>{a.title || untitled}</h3>
          <p style={{ fontSize: em(15), color: "#585858", margin: "1em 0 2.6em" }}>{a.authorName} &nbsp;·&nbsp; {day}</p>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 854fr) minmax(0, 412fr)", columnGap: em(30), alignItems: "start" }}>
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {first && <img src={src(first.file)} alt="" style={{ width: "100%", borderRadius: em(8), marginBottom: em(32) }} />}
              <div className="space-y-[1.6em]" style={{ fontSize: em(17), lineHeight: 1.7, color: "#585858" }}>
                <p>{a.authorName}</p>
                <Text body={a.body} empty={empty} sub={{ fontFamily: SERIF, fontWeight: 700, fontSize: "1.35em", lineHeight: 1.3, color: "#14130f" }} />
                <More a={a} className="space-y-[0.4em]" />
              </div>
            </div>
            <div style={{ border: `${em(1)} solid #e6e4df`, borderRadius: em(8), padding: `${em(90)} ${em(50)}`, textAlign: "center" }}>
              <p style={{ fontSize: em(28), lineHeight: 1.35, fontWeight: 700, fontFamily: SERIF }}>{T.fr.letter}</p>
              <div style={{ height: em(48), background: "#161616", borderRadius: em(4), margin: `${em(36)} 0 ${em(20)}` }} />
              <div style={{ height: em(46), background: "#6cb33f", borderRadius: em(4) }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Phone({ a, paper, empty, untitled }: Props) {
  const [first] = a.media, accent = surface(paper).accent;
  return (
    <div className="mx-auto w-[372px] max-w-full rounded-[40px] bg-ink p-2.5" lang="fr">
      <div tabIndex={0} className="h-[min(640px,62vh)] overflow-y-auto rounded-[30px] bg-white">
        {first ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src(first.file)} alt="" className="h-60 w-full object-cover" />
        ) : (
          <div className="h-24 bg-panel" />
        )}
        <div className="space-y-3 px-6 pb-10 pt-5 text-ink">
          {a.category && (
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: accent }}>
              <span className="h-0.5 w-5" style={{ background: accent }} /> {a.category}
            </p>
          )}
          <h3 className="font-display text-[33px] leading-[1.1]">{a.title || untitled}</h3>
          {a.summary && <p className="text-[17px] italic leading-normal text-secondary" style={{ fontFamily: SERIF }}>{a.summary}</p>}
          <p className="border-b border-rule pb-4 text-xs text-secondary">{a.authorName}</p>
          <div className="space-y-4 pt-1 text-[17px] leading-relaxed" style={{ fontFamily: SERIF }}>
            <Text body={a.body} empty={empty} sub={{ fontWeight: 700, fontSize: "1.15em" }} />
            <More a={a} className="space-y-1" />
          </div>
        </div>
      </div>
    </div>
  );
}

function Newspaper({ a, paper, empty, untitled }: Props) {
  const [first] = a.media;
  return (
    <div className="border border-rule bg-white p-5 text-[#14130f] shadow-sm sm:p-8" lang="fr">
      <div className="mb-4 flex items-center justify-between border-b border-ink pb-2 text-[11px]">
        <PaperLogo id={paper} />
        <span>{longDay(a.planned || today(), "fr")}</span>
      </div>
      <h3 className="text-3xl font-bold leading-tight sm:text-4xl" style={{ fontFamily: SERIF }}>{a.title || untitled}</h3>
      {a.summary && <p className="mt-2 text-base italic" style={{ fontFamily: SERIF }}>{a.summary}</p>}
      <p className="mb-3 mt-2 text-xs font-bold">{a.authorName}</p>
      {first && (
        <figure className="mb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src(first.file)} alt="" className="max-h-96 w-full object-cover" />
          {captionOf(first) && <figcaption className="mt-1 text-[11px] font-semibold">{captionOf(first)}</figcaption>}
        </figure>
      )}
      <div className="gap-5 text-justify text-[13px] leading-[1.35] [hyphens:auto] sm:columns-2 lg:columns-3 [&_p+p]:indent-3" style={{ fontFamily: SERIF }}>
        <Text body={a.body} empty={empty} sub={{ fontWeight: 700, margin: "0.7em 0 0.2em", textAlign: "left", breakAfter: "avoid" }} />
      </div>
    </div>
  );
}

/** The button, and the preview over the page. */
export function ArticlePreview({ a, lang }: { a: Article; lang: "fr" | "en" }) {
  const t = T[lang], box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("web");
  const [chosen, setChosen] = useState<PaperId | null>(null);
  useEffect(() => {
    if (open) box.current?.showModal();
  }, [open]);
  const views = (["web", "app", "print"] as const).filter((v) => !a.channels.length || a.channels.includes(v));
  const now = views.includes(view) ? view : views[0];
  const all = (a.papers.length ? a.papers : SURFACES.filter((s) => s.kind === "web").map((s) => s.id as PaperId)).filter((x) => now !== "print" || printPaper(x));
  const paper = chosen && all.includes(chosen) ? chosen : all[0];
  const props = { a, paper, empty: t.empty, untitled: t.untitled };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnGhost}>
        {t.open}
      </button>
      {open && (
        <dialog ref={box} onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && box.current?.close()} aria-label={t.title} className="m-auto w-[min(1000px,calc(100vw-24px))] max-w-none rounded-2xl bg-paper p-0 text-ink backdrop:bg-black/50">
          <div className="p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {views.map((v) => (
                <button key={v} type="button" aria-pressed={v === now} onClick={() => setView(v)} className={`rounded-full px-4 py-2 text-sm font-semibold ${v === now ? "bg-ink text-paper" : "hover:bg-panel"}`}>
                  {t[v]}
                </button>
              ))}
              <button type="button" onClick={() => box.current?.close()} className={`${btnGhost} ml-auto`}>
                {t.close}
              </button>
            </div>
            {all.length > 1 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {all.map((x) => (
                  <button key={x} type="button" aria-pressed={x === paper} onClick={() => setChosen(x)} className={`flex h-10 items-center rounded-lg border px-3 ${x === paper ? "border-ink" : "border-rule opacity-60 hover:opacity-100"}`}>
                    <PaperLogo id={x} />
                  </button>
                ))}
              </div>
            )}
            <p className="mb-3 text-xs text-secondary">{t.note[now]}</p>
            {paper && (now === "web" ? <Website {...props} /> : now === "app" ? <Phone {...props} /> : <Newspaper {...props} />)}
          </div>
        </dialog>
      )}
    </>
  );
}
