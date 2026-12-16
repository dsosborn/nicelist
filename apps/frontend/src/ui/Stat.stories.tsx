import type { Meta, StoryObj } from "@storybook/react-vite";
import { Stat } from "@/ui/Stat";

const meta = {
  title: "Data Display/Stat",
  component: Stat,
  tags: ["autodocs"],
  args: { label: "Still open", value: "4" },
} satisfies Meta<typeof Stat>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OpenGifts: Story = {};
