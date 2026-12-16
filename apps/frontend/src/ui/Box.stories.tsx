import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@/ui/Box";

const meta = {
  title: "Layout/Box",
  component: Box,
  tags: ["autodocs"],
  args: { children: "A box keeps its contents in normal flow." },
} satisfies Meta<typeof Box>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
