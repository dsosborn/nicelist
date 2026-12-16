import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tag } from "@/ui/Tag";

const meta = {
  title: "Data Display/Tag",
  component: Tag,
  tags: ["autodocs"],
  args: { children: "Under $25" },
} satisfies Meta<typeof Tag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Label: Story = {};

export const Removable: Story = {
  args: { onRemove: () => {} },
};
