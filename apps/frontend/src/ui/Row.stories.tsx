import type { Meta, StoryObj } from "@storybook/react-vite";
import { Row } from "@/ui/Row";
import { Spacer } from "@/ui/Spacer";

const meta = {
  title: "Layout/Row",
  component: Row,
  tags: ["autodocs"],
  args: { push: false },
} satisfies Meta<typeof Row>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Row {...args}>
      <span>Left</span>
      <span>Right</span>
    </Row>
  ),
};

export const Pushed: Story = {
  args: { push: true },
  render: (args) => (
    <Row {...args}>
      <span>This row sits at the end</span>
    </Row>
  ),
};

export const WithSpacer: Story = {
  render: () => (
    <Row>
      <span>Start</span>
      <Spacer />
      <span>End</span>
    </Row>
  ),
};
