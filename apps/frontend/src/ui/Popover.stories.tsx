import type { Meta, StoryObj } from "@storybook/react-vite";
import { Popover } from "@/ui/Popover";

const meta = {
  title: "Overlay/Popover",
  component: Popover,
  tags: ["autodocs"],
  args: { label: "Share", children: "Anyone with the link can shop this." },
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Share: Story = {};
