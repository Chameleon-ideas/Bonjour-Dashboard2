import type { Metadata } from "next";
import { NewsroomFrame } from "@/components/Newsroom";

export const metadata: Metadata = { title: "Altomédia · Salle de rédaction", robots: { index: false, follow: false } };

export default function NewsroomLayout({ children }: { children: React.ReactNode }) {
  return <NewsroomFrame>{children}</NewsroomFrame>;
}
