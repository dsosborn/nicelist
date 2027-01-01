import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  isExtensionSignedIn,
  fetchOwnerLists,
  addProductGiftFromExtension,
  signInWithGoogleInExtension,
  signInWithPassword,
  signOutFromExtension,
} = vi.hoisted(() => ({
  isExtensionSignedIn: vi.fn(),
  fetchOwnerLists: vi.fn(),
  addProductGiftFromExtension: vi.fn(),
  signInWithGoogleInExtension: vi.fn(),
  signInWithPassword: vi.fn(),
  signOutFromExtension: vi.fn(),
}));

vi.mock("../src/popup/client", () => ({
  isExtensionSignedIn,
  fetchOwnerLists,
  addProductGiftFromExtension,
  signInWithGoogleInExtension,
  signInWithPassword,
  signOutFromExtension,
}));

import { PopupApp } from "../src/popup/PopupApp";

const lists = [{ id: "list-1", name: "Birthday", recipientName: "Ada", isChild: false }];
const shopHtml = `<!doctype html><html><head>
  <script type="application/ld+json">
    {"@type":"Product","name":"Oak Mug","image":"https://cdn.example/mug.jpg","offers":{"price":"18.00"}}
  </script>
</head></html>`;

let root: Root | null = null;

function stubTab(url: string, html = shopHtml) {
  const executeScript = vi.fn(async () => [{ result: { html, href: url } }]);
  const create = vi.fn(async () => ({ id: 9 }));
  vi.stubGlobal("chrome", {
    tabs: {
      query: vi.fn(async () => [{ id: 2, url }]),
      create,
    },
    scripting: { executeScript },
  });
  return { executeScript, create };
}

async function renderApp() {
  const container = document.createElement("div");
  document.body.replaceChildren(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(PopupApp));
  });
  return container;
}

async function waitFor(check: () => void) {
  let last: unknown;
  for (let i = 0; i < 40; i++) {
    try {
      check();
      return;
    } catch (err) {
      last = err;
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  throw last;
}

function named(container: ParentNode, name: string) {
  const found = [...container.querySelectorAll("button")].find((el) =>
    (el.textContent || "").replace(/\s+/g, " ").trim().includes(name),
  );
  if (!found) throw new Error(`no button ${name}; saw ${container.textContent}`);
  return found as HTMLButtonElement;
}

function field(container: ParentNode, label: string) {
  const el = container.querySelector(`[aria-label="${label}"]`);
  if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLSelectElement)) {
    throw new Error(`missing ${label}`);
  }
  return el;
}

async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
  });
}

async function typeInto(el: HTMLInputElement, value: string) {
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("popup", () => {
  beforeEach(() => {
    isExtensionSignedIn.mockReset();
    fetchOwnerLists.mockReset();
    addProductGiftFromExtension.mockReset();
    signInWithGoogleInExtension.mockReset();
    signInWithPassword.mockReset();
    signOutFromExtension.mockReset();
    isExtensionSignedIn.mockResolvedValue(true);
    fetchOwnerLists.mockResolvedValue(lists);
    addProductGiftFromExtension.mockResolvedValue({ id: "gift-1", title: "Oak Mug" });
    signOutFromExtension.mockResolvedValue(undefined);
    signInWithPassword.mockResolvedValue(undefined);
    signInWithGoogleInExtension.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    if (root) {
      const current = root;
      root = null;
      await act(async () => current.unmount());
    }
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows a loading skeleton before the session resolves", async () => {
    isExtensionSignedIn.mockReturnValue(new Promise(() => {}));
    stubTab("https://shop.example/mug");
    const container = await renderApp();

    await waitFor(() => {
      const status = container.querySelector('[role="status"]');
      expect(status?.getAttribute("aria-label")).toBe("Loading");
    });
    expect(container.textContent).not.toContain("Sign out");
    expect(container.textContent).not.toContain("Add gift");
  });

  it("shows the signed-out form and a retryable error", async () => {
    isExtensionSignedIn.mockResolvedValue(false);
    stubTab("https://shop.example/mug");
    const container = await renderApp();

    await waitFor(() => {
      expect(container.querySelector("h1")?.textContent).toBe("Sign in");
    });
    expect(named(container, "Continue with Google")).toBeTruthy();
    expect(container.textContent).not.toContain("Sign out");

    signInWithPassword.mockRejectedValueOnce(new Error("Wrong password."));
    const email = container.querySelector('input[type="email"]');
    if (!(email instanceof HTMLInputElement)) throw new Error("missing email");
    await typeInto(email, "ada@example.com");
    const password = container.querySelector('input[type="password"]');
    if (!(password instanceof HTMLInputElement)) throw new Error("missing password");
    await typeInto(password, "secret");
    await click(named(container, "Sign in"));

    await waitFor(() => {
      expect(container.querySelector('[role="alert"]')?.textContent).toContain("Wrong password.");
    });
    signInWithPassword.mockResolvedValueOnce(undefined);
    await click(named(container, "Try again"));
    await waitFor(() => {
      expect(field(container, "Title")).toBeTruthy();
    });
    expect(signInWithPassword).toHaveBeenCalledTimes(2);
  });

  it("shows an empty state when there are no lists", async () => {
    fetchOwnerLists.mockResolvedValue([]);
    const { create } = stubTab("https://shop.example/mug");
    const container = await renderApp();

    await waitFor(() => {
      expect(container.textContent).toContain("You don't have a gift list yet.");
    });
    expect(container.querySelector('[aria-label="Title"]')).toBeNull();
    await click(named(container, "Open nicelist.co"));
    expect(create).toHaveBeenCalledWith({ url: "https://nicelist.co/list" });
  });

  it("shows an unsupported page instead of the popup address", async () => {
    const { executeScript, create } = stubTab("chrome-extension://abcdefghijklmnop/popup.html");
    const container = await renderApp();

    await waitFor(() => {
      expect(container.textContent).toContain("Open a product page to add it");
    });
    expect(executeScript).not.toHaveBeenCalled();
    expect(container.querySelector("form")).toBeNull();
    await click(named(container, "Open nicelist.co"));
    expect(create).toHaveBeenCalledWith({ url: "https://nicelist.co/" });
  });

  it("keeps an Amazon tab on the gift tag and never runs a page script", async () => {
    const url = "https://www.amazon.com/dp/B0TEST?th=1&psc=1";
    const { executeScript } = stubTab(
      url,
      "<html><head><title>Secret Kettle</title></head><body><h1 id='productTitle'>Secret Kettle</h1></body></html>",
    );
    const container = await renderApp();

    await waitFor(() => {
      expect(container.textContent).toContain("From Amazon");
    });
    expect(container.textContent).toContain("Your link is saved. Add a name so you remember it.");
    expect(container.textContent).not.toContain("Secret Kettle");
    expect(executeScript).not.toHaveBeenCalled();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('[aria-label="Price"]')).toBeNull();
    const thumb = container.querySelector('[data-testid="gift-placeholder"]');
    expect(thumb?.querySelector("svg")?.getAttribute("data-avatar")).toBe("gift");
    const title = field(container, "Title") as HTMLInputElement;
    expect(title.placeholder).toBe("What is it? e.g. Blue rain jacket");
    expect(title.value).toBe("");
    expect((field(container, "Product link") as HTMLInputElement).value).toBe(url);
    expect(document.activeElement).toBe(title);

    await typeInto(title, "Blue rain jacket");
    await click(named(container, "Add gift"));
    await waitFor(() => {
      expect(container.textContent).toContain("Added to Ada: Birthday");
    });
    expect(addProductGiftFromExtension).toHaveBeenCalledWith({
      listId: "list-1",
      title: "Blue rain jacket",
      url,
      priceCents: null,
      priceSource: null,
      notes: "",
      imageUrl: null,
    });
    expect(container.querySelector("form")).toBeNull();
    expect(executeScript).not.toHaveBeenCalled();
  });

  it("disables submit while saving, then confirms without the form", async () => {
    let resolveAdd: (value: { id: string; title: string | null }) => void = () => {};
    addProductGiftFromExtension.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAdd = resolve;
        }),
    );
    const { create } = stubTab("https://shop.example/mug");
    const close = vi.spyOn(window, "close").mockImplementation(() => {});
    const container = await renderApp();

    await waitFor(() => {
      expect((field(container, "Title") as HTMLInputElement).value).toBe("Oak Mug");
    });
    expect((field(container, "Price") as HTMLInputElement).value).toBe("18.00");
    await click(named(container, "Add gift"));
    await waitFor(() => {
      const button = named(container, "Adding");
      expect(button.disabled).toBe(true);
    });
    expect(addProductGiftFromExtension).toHaveBeenCalledTimes(1);
    expect(addProductGiftFromExtension).toHaveBeenCalledWith({
      listId: "list-1",
      title: "Oak Mug",
      url: "https://shop.example/mug",
      priceCents: 1800,
      priceSource: "PAGE",
      notes: "",
      imageUrl: "https://cdn.example/mug.jpg",
    });
    await click(named(container, "Adding"));
    expect(addProductGiftFromExtension).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveAdd({ id: "gift-1", title: "Oak Mug" });
    });
    await waitFor(() => {
      expect(container.textContent).toContain("Added to Ada: Birthday");
    });
    expect(container.textContent).toContain("Oak Mug");
    expect(container.querySelector("form")).toBeNull();
    await click(named(container, "View list"));
    expect(create).toHaveBeenCalledWith({ url: "https://nicelist.co/list?id=list-1" });
    await click(named(container, "Done"));
    expect(close).toHaveBeenCalled();
  });

  it("shows an error banner and retries the add", async () => {
    addProductGiftFromExtension
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce({ id: "gift-1", title: "Oak Mug" });
    stubTab("https://shop.example/mug");
    const container = await renderApp();

    await waitFor(() => {
      expect(named(container, "Add gift")).toBeTruthy();
    });
    await click(named(container, "Add gift"));
    await waitFor(() => {
      const alert = container.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain("Network down");
    });
    expect(named(container, "Add gift").disabled).toBe(false);
    await click(named(container, "Try again"));
    await waitFor(() => {
      expect(container.textContent).toContain("Added to Ada: Birthday");
    });
    expect(addProductGiftFromExtension).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows a load error when lists cannot be fetched", async () => {
    fetchOwnerLists.mockRejectedValueOnce(new Error("Could not load your lists."));
    stubTab("https://shop.example/mug");
    const container = await renderApp();

    await waitFor(() => {
      expect(container.querySelector('[role="alert"]')?.textContent).toContain(
        "Could not load your lists.",
      );
    });
    fetchOwnerLists.mockResolvedValueOnce(lists);
    await click(named(container, "Try again"));
    await waitFor(() => {
      expect((field(container, "Title") as HTMLInputElement).value).toBe("Oak Mug");
    });
  });

  it("signs out back to the sign-in form", async () => {
    stubTab("https://shop.example/mug");
    const container = await renderApp();
    await waitFor(() => {
      expect(named(container, "Sign out")).toBeTruthy();
    });
    await click(named(container, "Sign out"));
    await waitFor(() => {
      expect(container.querySelector("h1")?.textContent).toBe("Sign in");
    });
    expect(signOutFromExtension).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain("Sign out");
  });
});
