import type { Meta, StoryObj } from "@storybook/react-vite";
import { Wrap } from "@/ui/Wrap";

const meta = {
  title: "Layout/Wrap",
  component: Wrap,
  tags: ["autodocs"],
} satisfies Meta<typeof Wrap>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Wrap>
      {["Sweater", "Game", "Membership", "Local shop", "Experience"].map((item) => (
        <span key={item}>{item}</span>
      ))}
    </Wrap>
  ),
};
