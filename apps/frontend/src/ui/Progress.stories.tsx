import type { Meta, StoryObj } from "@storybook/react-vite";
import { Progress } from "@/ui/Progress";

const meta = {
  title: "Feedback/Progress",
  component: Progress,
  tags: ["autodocs"],
  args: { label: "Gifts purchased", value: 2, max: 5 },
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Purchased: Story = {};
