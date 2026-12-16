import { body, handle } from "@/server/http";
import { InputError } from "@/server/repo";
import { adManagerConfig, adManagerUnits, configuredSites, setAdManager, type AdManagerConfig } from "@/server/wordpress";
import { SURFACES, type PaperId } from "@/lib/data";

export const dynamic = "force-dynamic";
const PAPERS = SURFACES.filter((s) => s.kind === "web").map((s) => s.id as PaperId);

async function view(sites?: unknown) {
  const cfg = await adManagerConfig();
  const connected = Object.keys(configuredSites());
  return {
    ...cfg,
    connected,
    units: cfg.network ? Object.fromEntries(await Promise.all(PAPERS.map(async (p) => [p, await adManagerUnits(cfg.network, p)]))) : {},
    sites,
  };
}

export async function GET() {
  return handle(() => view());
}

/** { network: "12345678", papers: { bonjour: true, ... } } */
export async function PUT(req: Request) {
  const b = await body(req);
  return handle(async () => {
    const network = String(b.network ?? "").trim();
    if (network && !/^\d{1,20}$/.test(network)) throw new InputError("networkCode");
    const papers: AdManagerConfig["papers"] = {};
    const raw = (b.papers ?? {}) as Record<string, unknown>;
    for (const p of PAPERS) papers[p] = !!raw[p];
    const sites = await setAdManager({ network, papers });
    return view(sites);
  });
}
