import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GiftForm } from "@/components/GiftForm";

const preview = {
  title: "Electric kettle",
  price: 3500,
  imageUrl: "https://images.example/kettle.jpg",
  variantNote: null,
  url: null,
};

async function openForm(onPreview: (url: string) => Promise<typeof preview>) {
  const user = userEvent.setup();
  const onAdd = vi.fn().mockResolvedValue(undefined);
  const { container } = render(<GiftForm onAdd={onAdd} onPreview={onPreview} />);
  await user.click(screen.getByRole("button", { name: "Add gift" }));
  return { user, onAdd, container };
}

describe("gift form", () => {
  it("hides the price field and shows no image for an Amazon link", async () => {
    const onPreview = vi.fn().mockResolvedValue(preview);
    const { user, container } = await openForm(onPreview);
    await user.type(screen.getByLabelText("Product link"), "https://www.amazon.com/dp/B0KETTLE");
    await user.tab();
    await waitFor(() => expect(onPreview).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "More details" }));
    await waitFor(() => expect((screen.getAllByLabelText("Title")[0] as HTMLInputElement).value).toBe("Electric kettle"));
    expect(screen.queryByLabelText("Price")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("sends the budget tier the owner picked and no price for an Amazon link", async () => {
    const { user, onAdd } = await openForm(vi.fn().mockResolvedValue(preview));
    await user.type(screen.getByLabelText("Product link"), "https://www.amazon.com/dp/B0KETTLE");
    await user.tab();
    await user.click(screen.getByRole("button", { name: "More details" }));
    await user.selectOptions(screen.getByLabelText("Budget tier"), "MID");
    await user.click(screen.getAllByRole("button", { name: "Add gift" }).at(-1)!);
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0]).toMatchObject({
      url: "https://www.amazon.com/dp/B0KETTLE",
      price: null,
      priceSource: null,
      priceBand: "MID",
      imageUrl: null,
    });
  });

  it("does not send a price typed before the link turned out to be Amazon", async () => {
    const { user, onAdd } = await openForm(vi.fn().mockResolvedValue(preview));
    await user.type(screen.getByLabelText("Product link"), "https://shop.example.com/kettle");
    await user.click(screen.getByRole("button", { name: "More details" }));
    await user.type(screen.getByLabelText("Price"), "25");
    await user.clear(screen.getByLabelText("Product link"));
    await user.type(screen.getByLabelText("Product link"), "https://www.amazon.com/dp/B0KETTLE");
    await user.click(screen.getAllByRole("button", { name: "Add gift" }).at(-1)!);
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0]).toMatchObject({ price: null, priceBand: null });
  });

  it("fills the price from another shop and submits it as a page price", async () => {
    const { user, onAdd, container } = await openForm(vi.fn().mockResolvedValue(preview));
    await user.type(screen.getByLabelText("Product link"), "https://shop.example.com/kettle");
    await user.tab();
    await user.click(screen.getByRole("button", { name: "More details" }));
    await waitFor(() => expect((screen.getByLabelText("Price") as HTMLInputElement).value).toBe("35.00"));
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://images.example/kettle.jpg");
    await user.click(screen.getAllByRole("button", { name: "Add gift" }).at(-1)!);
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0]).toMatchObject({
      price: 3500,
      priceSource: "PAGE",
      priceBand: null,
      imageUrl: "https://images.example/kettle.jpg",
    });
  });

  it("marks a price the owner edits after a pre-fill as the owner's", async () => {
    const { user, onAdd } = await openForm(vi.fn().mockResolvedValue(preview));
    await user.type(screen.getByLabelText("Product link"), "https://shop.example.com/kettle");
    await user.tab();
    await user.click(screen.getByRole("button", { name: "More details" }));
    await waitFor(() => expect((screen.getByLabelText("Price") as HTMLInputElement).value).toBe("35.00"));
    await user.clear(screen.getByLabelText("Price"));
    await user.type(screen.getByLabelText("Price"), "30");
    await user.click(screen.getAllByRole("button", { name: "Add gift" }).at(-1)!);
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0]).toMatchObject({ price: 3000, priceSource: "OWNER" });
  });
});
