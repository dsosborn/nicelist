import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmptyState } from "@/ui/EmptyState";

const meta = {
  title: "Data Display/EmptyState",
  component: EmptyState,
  tags: ["autodocs"],
  args: {
    title: "No gifts yet",
    children: "Add a link from any shop, or a wish with no shop at all.",
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoGifts: Story = {};
