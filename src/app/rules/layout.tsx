import type { Metadata } from "next";
import { NewsroomFrame } from "@/components/Newsroom";

export const metadata: Metadata = { title: "Altomédia · Règles de parution", robots: { index: false, follow: false } };

export default function RulesLayout({ children }: { children: React.ReactNode }) {
  return <NewsroomFrame>{children}</NewsroomFrame>;
}
