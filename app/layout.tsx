import type { Metadata } from "next";
import "./globals.css";
import { Navigation } from "./navigation";

export const metadata: Metadata = {
  title: "Backroom — Personal Knowledge",
  description: "Organize what you learn and review it over time.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col"><Navigation />{children}</body>
    </html>
  );
}
