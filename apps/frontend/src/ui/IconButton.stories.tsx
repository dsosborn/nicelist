import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "@/ui/IconButton";

const meta = {
  title: "Buttons/IconButton",
  component: IconButton,
  tags: ["autodocs"],
  args: { "aria-label": "Decrease quantity", children: "−", variant: "quiet" },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Quiet: Story = {};

export const Solid: Story = {
  args: { variant: "solid", "aria-label": "Add", children: "+" },
};
