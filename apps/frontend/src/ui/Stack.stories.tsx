import type { Meta, StoryObj } from "@storybook/react-vite";
import { Stack } from "@/ui/Stack";

const meta = {
  title: "Layout/Stack",
  component: Stack,
  tags: ["autodocs"],
} satisfies Meta<typeof Stack>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Stack>
      <span>First</span>
      <span>Second</span>
      <span>Third</span>
    </Stack>
  ),
};
