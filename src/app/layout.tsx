import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "../styles/tailwind-overrides.css";
import { ThemeProvider } from "@/components/theme";

export const metadata: Metadata = {
  title: {
    template: "newgl - %s",
    default: "newgl"
  },
  description: "The GL of accountants, by accountants, for accountants.",
  icons: { icon: "/logo.svg", shortcut: "/logo.svg", apple: "/logo.svg" }
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

// AppShell (sidebar/nav) moved to src/app/(app)/layout.tsx -- (auth) pages
// (login/signup) must not render inside it. This root layout is now just
// the html/body shell + theming, shared by both route groups.
export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
