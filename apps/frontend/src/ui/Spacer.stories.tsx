import type { Meta, StoryObj } from "@storybook/react-vite";
import { Row } from "@/ui/Row";
import { Spacer } from "@/ui/Spacer";

const meta = {
  title: "Layout/Spacer",
  component: Spacer,
  tags: ["autodocs"],
} satisfies Meta<typeof Spacer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BetweenItems: Story = {
  render: () => (
    <Row>
      <span>Start</span>
      <Spacer />
      <span>End</span>
    </Row>
  ),
};
