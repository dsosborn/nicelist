import type { Metadata } from "next";
import { Suspense } from "react";
import * as stylex from "@stylexjs/stylex";
import { AgentTools } from "@/components/AgentTools";
import { TagManager } from "@/components/TagManager";
import { AuthProvider } from "@/context/AuthContext";
import { display, mono, sans } from "@/fonts/fonts";
import { SkipNav } from "@/ui/SkipNav";
import { colors, font } from "@/ui/tokens.stylex";
import "./globals.css";

const styles = stylex.create({
  html: {
    colorScheme: {
      default: "light",
      "@media (prefers-color-scheme: dark)": "dark",
    },
  },
  body: {
    color: colors.foreground,
    backgroundColor: colors.background,
    fontFamily: font.family,
    fontSize: font.bodySize,
    lineHeight: font.bodyLine,
    WebkitFontSmoothing: "antialiased",
    MozOsxFontSmoothing: "grayscale",
  },
});

export const metadata: Metadata = {
  title: "Nicelist",
  description: "Nicelist 2026",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const html = stylex.props(styles.html);
  const body = stylex.props(styles.body);

  return (
    <html
      lang="en"
      className={[html.className, sans.variable, display.variable, mono.variable]
        .filter(Boolean)
        .join(" ")}
      style={html.style}
    >
      <body className={body.className} style={body.style}>
        <SkipNav />
        <AuthProvider>
          <Suspense fallback={null}>
            <AgentTools />
            <TagManager />
          </Suspense>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
