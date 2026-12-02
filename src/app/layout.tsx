import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";

// Both fonts cover Cyrillic Extended, which holds the Kazakh letters (ә ғ қ ң ө ұ ү һ).
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const lora = Lora({ variable: "--font-lora", subsets: ["latin", "cyrillic", "cyrillic-ext"] });

export const metadata: Metadata = {
  title: "AI Museum",
  description: "Digitize exhibits, print Kazakh-styled QR labels, and let visitors hear each exhibit's story from an AI guide that never invents facts.",
};

export const viewport: Viewport = { themeColor: "#1d3f72", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="kk" className={`${inter.variable} ${lora.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
