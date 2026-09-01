import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { ThemeProvider } from "next-themes";
import "react-toastify/dist/ReactToastify.css";
import "./globals.css";
import { RootProviders } from "../contexts/Providers";
import { AppToastContainer } from "@/components/ui/app-toast-container";
import { buildSocialMetadata } from "@/lib/metadata/og";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ??
  "http://localhost:3000";
const defaultTitle = "MidNight";
const defaultDescription =
  "Plataforma de fichas de RPG para o sistema de The Mental World.";
const socialMetadata = buildSocialMetadata({
  title: defaultTitle,
  description: defaultDescription,
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const brevis = localFont({
  src: "./fonts/brevis.otf",
  variable: "--font-brevis",
});

const futuraProBook = localFont({
  src: "./fonts/futura-pro-book.ttf",
  variable: "--font-futura-pro-book",
});

export const metadata: Metadata = {
  title: {
    default: defaultTitle,
    template: `%s - ${defaultTitle}`,
  },
  description: defaultDescription,
  metadataBase: new URL(siteUrl),
  ...socialMetadata,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${brevis.variable} ${futuraProBook.variable} antialiased`}
      >
        <RootProviders>
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
              themes={["dark"]}
            enableSystem={false}
          >
            <div className="relative min-h-screen">
              {children}
              <AppToastContainer />
            </div>
          </ThemeProvider>
        </RootProviders>
      </body>
    </html>
  );
}
