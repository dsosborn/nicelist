import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { GiftDetails } from "@/components/BuyDialog";

vi.mock("@/lib/api", () => ({
  readProduct: vi.fn(),
}));

import { readProduct } from "@/lib/api";

const product = {
  title: "Ludlow shirt",
  price: 14800,
  color: null,
  size: null,
  variants: [],
  image: "https://www.jcrew.com/img.jpg",
};

describe("gift preview", () => {
  it("shows a stored product image and does not fetch again", () => {
    const { container } = render(
      <GiftDetails
        gift={{
          title: "Ludlow shirt",
          url: "https://www.jcrew.com/p/shirt",
          image: "https://www.jcrew.com/img.jpg",
        }}
      />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://www.jcrew.com/img.jpg",
    );
    expect(screen.getByText("Ludlow shirt")).toBeTruthy();
    expect(readProduct).not.toHaveBeenCalled();
  });

  it("loads the preview from the product page when the gift has only a link", async () => {
    vi.mocked(readProduct).mockResolvedValue(product);
    const { container } = render(
      <GiftDetails gift={{ title: null, url: "https://www.jcrew.com/p/shirt", image: null }} />,
    );
    expect(await screen.findByText("Ludlow shirt")).toBeTruthy();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://www.jcrew.com/img.jpg",
    );
  });
});
