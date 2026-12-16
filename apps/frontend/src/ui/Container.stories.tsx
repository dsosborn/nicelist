import type { Meta, StoryObj } from "@storybook/react-vite";
import { Container } from "@/ui/Container";

const meta = {
  title: "Layout/Container",
  component: Container,
  tags: ["autodocs"],
  args: { children: "Pages stay in one column, 720 pixels wide at most." },
} satisfies Meta<typeof Container>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
