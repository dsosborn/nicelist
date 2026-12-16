import type { Meta, StoryObj } from "@storybook/react-vite";
import { VisuallyHidden } from "@/ui/VisuallyHidden";

const meta = {
  title: "Typography/VisuallyHidden",
  component: VisuallyHidden,
  tags: ["autodocs"],
} satisfies Meta<typeof VisuallyHidden>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NameForAControl: Story = {
  render: () => (
    <button type="button">
      ×<VisuallyHidden>Close</VisuallyHidden>
    </button>
  ),
};
