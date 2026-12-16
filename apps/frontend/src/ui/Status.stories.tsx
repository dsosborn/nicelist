import type { Meta, StoryObj } from "@storybook/react-vite";
import { Stack } from "@/ui/Stack";
import { Status } from "@/ui/Status";

const meta = {
  title: "Data Display/Status",
  component: Status,
  tags: ["autodocs"],
  args: { tone: "open", children: "Available" },
} satisfies Meta<typeof Status>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Available: Story = {};

export const Taken: Story = {
  args: { tone: "taken", children: "Taken by Sam — getting the blue one" },
};

export const Bought: Story = {
  args: { tone: "bought", children: "Bought by Jo" },
};

export const AllTones: Story = {
  render: () => (
    <Stack>
      <Status tone="open">Available</Status>
      <Status tone="taken">Taken by Sam</Status>
      <Status tone="bought">Bought by Jo</Status>
    </Stack>
  ),
};
