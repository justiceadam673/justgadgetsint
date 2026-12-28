import type { Metadata } from "next";
import "./globals.css";
import "./signed-in.css";
import "./motion.css";
import "./price-list.css";
import { OPEN_GRAPH, SHARE_IMAGE, STORE_DESCRIPTION } from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl() || "http://localhost:3000"),
  openGraph: { ...OPEN_GRAPH, images: [SHARE_IMAGE] },
  // The code Google Search Console gives to prove who owns the site.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
  twitter: { card: "summary_large_image" },
  title: "JUSTGadget | Tested Phones, Laptops & Gadgets in Nigeria",
  description: STORE_DESCRIPTION,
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
