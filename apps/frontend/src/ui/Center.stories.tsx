import type { Meta, StoryObj } from "@storybook/react-vite";
import { Center } from "@/ui/Center";

const meta = {
  title: "Layout/Center",
  component: Center,
  tags: ["autodocs"],
  args: { children: "Centered" },
} satisfies Meta<typeof Center>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
