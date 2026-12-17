import { afterEach, describe, expect, it, vi } from "vitest";
import { readActiveTabProduct } from "../src/popup/PopupApp";

function stubChrome(
  tab: { id?: number; url?: string },
  html: string,
  href: string,
) {
  const executeScript = vi.fn(async () => [{ result: { html, href } }]);
  vi.stubGlobal("chrome", {
    tabs: { query: vi.fn(async () => [tab]) },
    scripting: { executeScript },
  });
  return executeScript;
}

describe("readActiveTabProduct", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not call executeScript on an Amazon tab and keeps only the address", async () => {
    const url = "https://www.amazon.com/dp/B0TEST?th=1&psc=1";
    const executeScript = stubChrome(
      { id: 4, url },
      "<html><head><title>Electric Kettle</title></head><body><h1>Electric Kettle</h1></body></html>",
      url,
    );

    const product = await readActiveTabProduct();

    expect(executeScript).not.toHaveBeenCalled();
    expect(product).toEqual({
      title: "",
      url,
      priceCents: null,
      variantNote: "",
      imageUrl: null,
    });
  });

  it("calls executeScript on a non-Amazon tab and reads the page", async () => {
    const url = "https://shop.example/p/VARIANT?th=1&psc=1&size=M#details";
    const executeScript = stubChrome(
      { id: 8, url },
      `<!doctype html>
        <html>
          <head>
            <script type="application/ld+json">
              {"@type":"Product","name":" Merino Crew Sweater ","image":"https://cdn.example/sweater.jpg","offers":{"price":"68.50"}}
            </script>
          </head>
        </html>`,
      url,
    );

    const product = await readActiveTabProduct();

    expect(executeScript).toHaveBeenCalledTimes(1);
    expect(executeScript).toHaveBeenCalledWith({
      target: { tabId: 8 },
      func: expect.any(Function),
    });
    expect(product).toEqual({
      title: "Merino Crew Sweater",
      url,
      priceCents: 6850,
      variantNote: "",
      imageUrl: "https://cdn.example/sweater.jpg",
    });
  });

  it.each([
    "chrome-extension://abcdefghijklmnop/popup.html",
    "chrome://newtab",
    "about:blank",
    "file:///tmp/page.html",
  ])("does not read %s or run a page script", async (url) => {
    document.title = "Popup document";
    const executeScript = stubChrome(
      { id: 3, url },
      "<html><head><title>Scraped</title></head></html>",
      url,
    );

    await expect(readActiveTabProduct()).resolves.toBeNull();
    expect(executeScript).not.toHaveBeenCalled();
  });

  it("does not keep a non-http address returned by the page script", async () => {
    const executeScript = stubChrome(
      { id: 5, url: "https://shop.example/mug" },
      "<html><head><title>Mug</title></head></html>",
      "chrome-extension://abcdefghijklmnop/popup.html",
    );

    await expect(readActiveTabProduct()).resolves.toBeNull();
    expect(executeScript).toHaveBeenCalledTimes(1);
  });

  it("does not run a page script when the tab has no id", async () => {
    const executeScript = stubChrome(
      { url: "https://shop.example/mug" },
      "<html><head><title>Mug</title></head></html>",
      "https://shop.example/mug",
    );

    await expect(readActiveTabProduct()).resolves.toBeNull();
    expect(executeScript).not.toHaveBeenCalled();
  });
});
