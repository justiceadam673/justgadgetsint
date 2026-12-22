import type { Metadata } from "next";
import "./globals.css";
import "./signed-in.css";
import "./motion.css";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl() || "http://localhost:3000"),
  openGraph: { siteName: "JUSTGadget", type: "website", locale: "en_NG" },
  twitter: { card: "summary_large_image" },
  title: "JUSTGadget | Tested Gadgets. Honest Prices.",
  description: "Premium phones, tested devices and honest after-sales support in Bauchi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`
      
         h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
