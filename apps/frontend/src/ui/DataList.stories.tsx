import type { Meta, StoryObj } from "@storybook/react-vite";
import { DataList } from "@/ui/DataList";

const meta = {
  title: "Data Display/DataList",
  component: DataList,
  tags: ["autodocs"],
  args: {
    items: [
      { label: "Status", value: "Reserved" },
      { label: "Quantity", value: "1" },
      { label: "Price", value: "$45.00" },
    ],
  },
} satisfies Meta<typeof DataList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Gift: Story = {};
