import type { Meta, StoryObj } from "@storybook/react-vite";
import { Fieldset } from "@/ui/Fieldset";
import { Input } from "@/ui/Input";

const meta = {
  title: "Forms/Fieldset",
  component: Fieldset,
  tags: ["autodocs"],
  args: { legend: "Gift", children: <Input aria-label="Title" placeholder="Title" /> },
} satisfies Meta<typeof Fieldset>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
