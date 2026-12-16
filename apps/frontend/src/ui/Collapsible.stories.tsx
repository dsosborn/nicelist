import type { Meta, StoryObj } from "@storybook/react-vite";
import { Collapsible } from "@/ui/Collapsible";
import { Input } from "@/ui/Input";

const meta = {
  title: "Disclosure/Collapsible",
  component: Collapsible,
  tags: ["autodocs"],
  args: {
    label: "More details",
    children: <Input aria-label="Notes" placeholder="Notes, such as size or which shop" />,
  },
} satisfies Meta<typeof Collapsible>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MoreDetails: Story = {};
