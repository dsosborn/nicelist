import type { Meta, StoryObj } from "@storybook/react-vite";
import { NativeSelect } from "@/ui/NativeSelect";

const meta = {
  title: "Forms/NativeSelect",
  component: NativeSelect,
  tags: ["autodocs"],
  args: { "aria-label": "Gift type", defaultValue: "PRODUCT" },
} satisfies Meta<typeof NativeSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const GiftType: Story = {
  render: (args) => (
    <NativeSelect {...args}>
      <option value="PRODUCT">Product link</option>
      <option value="CUSTOM">Custom gift</option>
      <option value="EXPERIENCE">Experience</option>
      <option value="MEMBERSHIP">Membership</option>
    </NativeSelect>
  ),
};
