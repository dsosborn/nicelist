import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert } from "@/ui/Alert";

const meta = {
  title: "Feedback/Alert",
  component: Alert,
  tags: ["autodocs"],
  args: { children: "A product needs a link." },
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Error: Story = {};
