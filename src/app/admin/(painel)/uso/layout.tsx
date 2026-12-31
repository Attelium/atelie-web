import type { Metadata } from "next";

export const metadata: Metadata = { title: "Uso do produto" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
