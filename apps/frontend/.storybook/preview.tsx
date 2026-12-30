import type { Decorator, Preview } from "@storybook/react-vite";
import { useLayoutEffect, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, darkTheme, font, lightTheme } from "@/ui/tokens.stylex";
import "../src/fonts/fonts.css";
import "../src/app/globals.css";

const shell = stylex.create({
  canvas: {
    color: colors.foreground,
    backgroundColor: colors.background,
    fontFamily: font.family,
    fontSize: font.bodySize,
    lineHeight: font.bodyLine,
    minHeight: "100vh",
    padding: "1.25rem",
    boxSizing: "border-box",
    WebkitFontSmoothing: "antialiased",
    MozOsxFontSmoothing: "grayscale",
  },
  light: { colorScheme: "light" },
  dark: { colorScheme: "dark" },
  system: {
    colorScheme: {
      default: "light",
      "@media (prefers-color-scheme: dark)": "dark",
    },
  },
});

function classTokens(className: string | undefined) {
  return className ? className.split(/\s+/).filter(Boolean) : [];
}

function applyDocumentTheme(scheme: string) {
  const html = document.documentElement;
  html.classList.remove(
    ...classTokens(stylex.props(lightTheme).className),
    ...classTokens(stylex.props(darkTheme).className),
  );
  if (scheme === "light" || scheme === "dark") {
    html.dataset.theme = scheme;
    html.style.colorScheme = scheme;
    html.classList.add(
      ...classTokens(stylex.props(scheme === "dark" ? darkTheme : lightTheme).className),
    );
  } else {
    delete html.dataset.theme;
    html.style.colorScheme = "";
  }
}

function ThemeCanvas({ scheme, children }: { scheme: string; children: ReactNode }) {
  useLayoutEffect(() => {
    applyDocumentTheme(scheme);
    return () => applyDocumentTheme("system");
  }, [scheme]);
  return (
    <div
      {...stylex.props(
        shell.canvas,
        scheme === "dark" ? shell.dark : scheme === "light" ? shell.light : shell.system,
        scheme === "dark" ? darkTheme : scheme === "light" ? lightTheme : null,
      )}
    >
      {children}
    </div>
  );
}

const withCanvas: Decorator = (Story, context) => (
  <ThemeCanvas scheme={context.globals.colorScheme ?? "system"}>
    <Story />
  </ThemeCanvas>
);

const preview: Preview = {
  decorators: [withCanvas],
  initialGlobals: {
    colorScheme: "system",
  },
  globalTypes: {
    colorScheme: {
      description: "Color scheme",
      toolbar: {
        icon: "circlehollow",
        items: [
          { value: "system", title: "System" },
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: "fullscreen",
    options: {
      storySort: {
        order: [
          "Foundations",
          "Layout",
          "Typography",
          "Buttons",
          "Forms",
          "Data Display",
          "Feedback",
          "Overlay",
          "Disclosure",
          "Navigation",
          "Nicelist",
        ],
      },
    },
  },
};

export default preview;
