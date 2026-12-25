import type { Metadata } from "next";
import { NewsroomFrame } from "@/components/Newsroom";

export const metadata: Metadata = { title: "Altomédia Hub", robots: { index: false, follow: false } };

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return <NewsroomFrame wide>{children}</NewsroomFrame>;
}
