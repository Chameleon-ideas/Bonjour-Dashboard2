import { redirect } from "next/navigation";

// An edition opens on the Editions page, in its place in the list. This address stays for the links that lead to it.
export default async function Edition({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/print?open=${encodeURIComponent(decodeURIComponent((await params).id))}`);
}
