import type { Decorator, Preview } from "@storybook/react-vite";
import * as stylex from "@stylexjs/stylex";
import { colors, darkTheme, font, lightTheme } from "@/ui/tokens.stylex";
import "../src/app/globals.css";

const shell = stylex.create({
  canvas: {
    color: colors.foreground,
    backgroundColor: colors.background,
    fontFamily: font.family,
    fontSize: font.bodySize,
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

const withCanvas: Decorator = (Story, context) => {
  const scheme = context.globals.colorScheme ?? "system";
  return (
    <div
      {...stylex.props(
        shell.canvas,
        scheme === "dark" ? shell.dark : scheme === "light" ? shell.light : shell.system,
        scheme === "dark" ? darkTheme : scheme === "light" ? lightTheme : null,
      )}
    >
      <Story />
    </div>
  );
};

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
