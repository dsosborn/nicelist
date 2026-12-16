import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card } from "@/ui/Card";

const meta = {
  title: "Data Display/Card",
  component: Card,
  tags: ["autodocs"],
  args: { children: "Navy cable sweater. Size M, navy." },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
