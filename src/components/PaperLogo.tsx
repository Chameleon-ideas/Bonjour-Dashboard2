import { surface, type SurfaceId } from "@/lib/data";

const FILE: Partial<Record<SurfaceId, string>> = {
  laction: "laction", metropolitain: "lemetropolitan", regional: "leregional", rempart: "lerempart", bonjour: "bonjourontario",
};

/** A newspaper's own logo, at a size that sits well beside the others. */
export function PaperLogo({ id, large }: { id: SurfaceId; large?: boolean }) {
  const name = surface(id).name;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/logos/${FILE[id]}.png`} alt={name} title={name} className={`w-auto ${id === "bonjour" ? (large ? "h-9" : "h-7") : large ? "h-7" : "h-5"}`} />;
}
