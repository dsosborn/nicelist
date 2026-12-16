import type { Meta, StoryObj } from "@storybook/react-vite";
import { Menu } from "@/ui/Menu";

const meta = {
  title: "Overlay/Menu",
  component: Menu,
  tags: ["autodocs"],
  args: {
    label: "Switch list",
    items: [
      { id: "l1", label: "Ada: Christmas", onSelect: () => {} },
      { id: "l2", label: "Leo: Leo", onSelect: () => {} },
    ],
  },
} satisfies Meta<typeof Menu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SwitchList: Story = {};
