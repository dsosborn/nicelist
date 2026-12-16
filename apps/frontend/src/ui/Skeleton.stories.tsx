import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "@/ui/Skeleton";

const meta = {
  title: "Feedback/Skeleton",
  component: Skeleton,
  tags: ["autodocs"],
  args: { label: "Loading the list" },
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Line: Story = {};
