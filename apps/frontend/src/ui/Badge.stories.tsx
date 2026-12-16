import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "@/ui/Badge";

const meta = {
  title: "Data Display/Badge",
  component: Badge,
  tags: ["autodocs"],
  args: { children: "Public" },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Public: Story = {};
