import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JUSTGadget | Tested Gadgets. Honest Prices.",
  description: "Premium phones, tested devices and honest after-sales support in Bauchi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`
      
         h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
