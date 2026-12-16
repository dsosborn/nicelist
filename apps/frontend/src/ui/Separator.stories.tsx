import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "@/ui/Separator";
import { Stack } from "@/ui/Stack";

const meta = {
  title: "Layout/Separator",
  component: Separator,
  tags: ["autodocs"],
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Stack>
      <span>Above</span>
      <Separator />
      <span>Below</span>
    </Stack>
  ),
};
