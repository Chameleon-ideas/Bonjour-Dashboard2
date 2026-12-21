import type { Metadata } from "next";
import { NewsroomFrame } from "@/components/Newsroom";

export const metadata: Metadata = { title: "Altomédia · Diffusion", robots: { index: false, follow: false } };

export default function PublishLayout({ children }: { children: React.ReactNode }) {
  return <NewsroomFrame>{children}</NewsroomFrame>;
}
