import type { Meta, StoryObj } from "@storybook/react-vite";
import { Text } from "@/ui/Text";

const meta = {
  title: "Typography/Text",
  component: Text,
  tags: ["autodocs"],
  args: {
    children: "People can mark gifts as taken, and you will not see that until you reveal the list.",
    tone: "default",
  },
} satisfies Meta<typeof Text>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Muted: Story = {
  args: { tone: "muted", children: "A note in a quieter color." },
};

export const Error: Story = {
  args: { tone: "error", children: "A product needs a link." },
};
