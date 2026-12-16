import type { Meta, StoryObj } from "@storybook/react-vite";
import { Grid } from "@/ui/Grid";

const meta = {
  title: "Layout/Grid",
  component: Grid,
  tags: ["autodocs"],
  args: { columns: 3 },
} satisfies Meta<typeof Grid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeColumns: Story = {
  render: (args) => (
    <Grid {...args}>
      <span>One</span>
      <span>Two</span>
      <span>Three</span>
    </Grid>
  ),
};
