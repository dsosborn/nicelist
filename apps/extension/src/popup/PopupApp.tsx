import { useEffect, useRef, useState, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { isAmazonUrl } from "../content/amazon";
import {
  readProductFromDocument,
  type ProductPageFields,
} from "../content/readProduct";
import {
  addProductGiftFromExtension,
  fetchOwnerLists,
  isExtensionSignedIn,
  signInWithGoogleInExtension,
  signInWithPassword,
  signOutFromExtension,
  type OwnerListOption,
} from "./client";
import { AvatarMark, BrandMark } from "./marks";
import { colors, font, radius } from "./tokens.stylex";

const DARK = "@media (prefers-color-scheme: dark)";
const LIGHT_CHEVRON =
  'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2016%2016%22%3E%3Cpath%20d%3D%22M4%206.5%208%2010.5%2012%206.5%22%20fill%3D%22none%22%20stroke%3D%22%231c1410%22%20stroke-width%3D%221.6%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")';
const DARK_CHEVRON =
  'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2016%2016%22%3E%3Cpath%20d%3D%22M4%206.5%208%2010.5%2012%206.5%22%20fill%3D%22none%22%20stroke%3D%22%23f6f1ea%22%20stroke-width%3D%221.6%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")';

const spin = stylex.keyframes({
  from: { transform: "rotate(0deg)" },
  to: { transform: "rotate(360deg)" },
});

const pulse = stylex.keyframes({
  "0%": { opacity: 1 },
  "50%": { opacity: 0.45 },
  "100%": { opacity: 1 },
});

const styles = stylex.create({
  shell: {
    width: 360,
    boxSizing: "border-box",
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 14,
    backgroundColor: colors.background,
    color: colors.foreground,
    fontFamily: font.family,
    fontSize: 16,
    colorScheme: {
      default: "light",
      [DARK]: "dark",
    },
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
    paddingBottom: 12,
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  mark: {
    width: 24,
    height: 24,
    flexShrink: 0,
  },
  wordmark: {
    fontSize: 18,
    fontWeight: 600,
    letterSpacing: "-0.04em",
    lineHeight: 1,
    color: colors.foreground,
  },
  signOut: {
    minHeight: 44,
    flexShrink: 0,
    paddingLeft: 8,
    paddingRight: 8,
    borderWidth: 0,
    borderStyle: "none",
    backgroundColor: "transparent",
    color: colors.muted,
    fontSize: 14,
    fontWeight: 500,
    fontFamily: "inherit",
    whiteSpace: "nowrap",
    cursor: "pointer",
  },
  stack: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  heading: {
    fontSize: 28,
    fontWeight: 500,
    letterSpacing: "-0.04em",
    lineHeight: 1.1,
    color: colors.foreground,
  },
  or: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.14em",
    textTransform: "uppercase",
    color: colors.accent,
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    fontSize: 14,
    fontWeight: 600,
    letterSpacing: "0.04em",
    color: colors.accent,
  },
  control: {
    minHeight: 44,
    width: "100%",
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.foreground,
    fontSize: 16,
    fontFamily: "inherit",
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 12,
    paddingRight: 12,
    "::placeholder": {
      color: colors.muted,
    },
  },
  select: {
    appearance: "none",
    paddingRight: 36,
    cursor: "pointer",
    backgroundRepeat: "no-repeat",
    backgroundPosition: "right 12px center",
    backgroundSize: "16px 16px",
    backgroundImage: {
      default: LIGHT_CHEVRON,
      [DARK]: DARK_CHEVRON,
    },
  },
  primary: {
    minHeight: 44,
    width: "100%",
    borderRadius: radius.control,
    borderWidth: 0,
    borderStyle: "none",
    backgroundColor: colors.solidBg,
    color: colors.solidFg,
    fontSize: 16,
    fontWeight: 600,
    fontFamily: "inherit",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    cursor: {
      default: "pointer",
      ":disabled": "not-allowed",
    },
    opacity: {
      default: 1,
      ":disabled": 0.6,
    },
  },
  google: {
    minHeight: 44,
    width: "100%",
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.foreground,
    fontSize: 16,
    fontWeight: 600,
    fontFamily: "inherit",
    cursor: {
      default: "pointer",
      ":disabled": "not-allowed",
    },
    opacity: {
      default: 1,
      ":disabled": 0.6,
    },
  },
  pill: {
    minHeight: 44,
    paddingLeft: 16,
    paddingRight: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.borderStrong,
    backgroundColor: "transparent",
    color: colors.foreground,
    fontSize: 15,
    fontWeight: 500,
    fontFamily: "inherit",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  wide: {
    width: "100%",
  },
  banner: {
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.error,
    backgroundColor: colors.surface,
    color: colors.error,
    padding: 12,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 8,
  },
  bannerText: {
    fontSize: 14,
    fontWeight: 500,
    lineHeight: 1.4,
    color: colors.error,
  },
  card: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    borderRadius: radius.card,
    padding: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.control,
    overflow: "hidden",
    flexShrink: 0,
  },
  cardCopy: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 600,
    letterSpacing: "-0.03em",
    color: colors.foreground,
  },
  cardSub: {
    fontSize: 13,
    lineHeight: 1.35,
    color: colors.muted,
  },
  noticeText: {
    fontSize: 18,
    fontWeight: 600,
    letterSpacing: "-0.03em",
    lineHeight: 1.3,
    color: colors.foreground,
  },
  confirm: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: 8,
  },
  check: {
    color: colors.statusOpen,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: 600,
    letterSpacing: "-0.03em",
    lineHeight: 1.3,
    color: colors.foreground,
  },
  confirmGift: {
    fontSize: 15,
    lineHeight: 1.4,
    color: colors.muted,
    overflowWrap: "anywhere",
  },
  bone: {
    height: 14,
    width: "100%",
    borderRadius: radius.control,
    backgroundColor: colors.border,
    animationName: pulse,
    animationDuration: "1.4s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  boneShort: {
    width: "46%",
  },
  boneTall: {
    height: 44,
  },
  spinner: {
    width: 16,
    height: 16,
    boxSizing: "border-box",
    borderRadius: radius.pill,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: "transparent",
    borderTopColor: "currentColor",
    display: "inline-block",
    flexShrink: 0,
    animationName: spin,
    animationDuration: "0.7s",
    animationIterationCount: "infinite",
    animationTimingFunction: "linear",
  },
});

type Added = {
  recipient: string;
  list: string;
  title: string;
  url: string;
  listId: string;
};

function isWebPage(url: string | undefined): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

function openNicelist(path: string) {
  const url = new URL(path, "https://nicelist.co").toString();
  if (typeof chrome !== "undefined" && typeof chrome.tabs?.create === "function") {
    void chrome.tabs.create({ url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function readActiveTabProduct(): Promise<ProductPageFields | null> {
  if (typeof chrome !== "undefined" && chrome.tabs?.query && chrome.scripting?.executeScript) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !isWebPage(tab.url)) return null;
    // Amazon's terms don't allow reading the page. The address is the whole product.
    if (isAmazonUrl(tab.url)) {
      return readProductFromDocument(new DOMParser().parseFromString("", "text/html"), tab.url);
    }
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        return {
          html: document.documentElement.outerHTML,
          href: window.location.href,
        };
      },
    });
    const first = results?.[0]?.result;
    if (first?.html && isWebPage(first.href)) {
      return readProductFromDocument(
        new DOMParser().parseFromString(first.html, "text/html"),
        first.href,
      );
    }
    return null;
  }
  if (isWebPage(window.location.href)) {
    return readProductFromDocument(document, window.location.href);
  }
  return null;
}

async function loadOwnerData() {
  const [ownerLists, page] = await Promise.all([fetchOwnerLists(), readActiveTabProduct()]);
  return { ownerLists, page };
}

export function PopupApp() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [lists, setLists] = useState<OwnerListOption[] | null>(null);
  const [listId, setListId] = useState("");
  const [product, setProduct] = useState<ProductPageFields | null>(null);
  const [amazonTab, setAmazonTab] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [priceTouched, setPriceTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authMode, setAuthMode] = useState<"google" | "password" | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState<Added | null>(null);
  const savingRef = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const amazon = isAmazonUrl(url);
  const formReady =
    signedIn === true &&
    lists !== null &&
    lists.length > 0 &&
    product !== null &&
    added === null &&
    !loadError;

  useEffect(() => {
    if (formReady && amazonTab) titleRef.current?.focus();
  }, [formReady, amazonTab]);

  function applyOwnerData(data: { ownerLists: OwnerListOption[]; page: ProductPageFields | null }) {
    setLoadError("");
    setSaveError("");
    setLists(data.ownerLists);
    setListId((current) =>
      data.ownerLists.some((item) => item.id === current) ? current : data.ownerLists[0]?.id ?? "",
    );
    setProduct(data.page);
    setAmazonTab(!!data.page && isAmazonUrl(data.page.url));
    if (!data.page) return;
    setTitle(data.page.title);
    setUrl(data.page.url);
    setPrice(data.page.priceCents != null ? (data.page.priceCents / 100).toFixed(2) : "");
    setPriceTouched(false);
    setNotes(data.page.variantNote);
    setImageUrl(data.page.imageUrl);
  }

  async function reload() {
    setLoadError("");
    try {
      applyOwnerData(await loadOwnerData());
    } catch (err) {
      setLoadError(message(err, "Could not load your lists."));
    }
  }

  useEffect(() => {
    let cancel = false;
    isExtensionSignedIn()
      .then(async (ok) => {
        if (cancel) return;
        if (!ok) {
          setSignedIn(false);
          return;
        }
        try {
          const data = await loadOwnerData();
          if (cancel) return;
          setSignedIn(true);
          applyOwnerData(data);
        } catch (err) {
          if (cancel) return;
          setSignedIn(true);
          setLoadError(message(err, "Could not load your lists."));
        }
      })
      .catch(() => {
        if (!cancel) setSignedIn(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function signOut() {
    await signOutFromExtension();
    setSignedIn(false);
    setLists(null);
    setProduct(null);
    setAdded(null);
    setAmazonTab(false);
    setLoadError("");
    setSaveError("");
    setAuthError("");
  }

  async function continueWithGoogle() {
    setAuthMode("google");
    setAuthError("");
    setAuthBusy(true);
    try {
      await signInWithGoogleInExtension();
      setSignedIn(true);
      await reload();
    } catch (err) {
      setAuthError(message(err, "Google sign-in failed."));
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitPassword() {
    setAuthMode("password");
    setAuthError("");
    setAuthBusy(true);
    try {
      await signInWithPassword(email, password);
      setSignedIn(true);
      await reload();
    } catch (err) {
      setAuthError(message(err, "Sign-in failed."));
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitGift() {
    if (savingRef.current || !lists) return;
    const chosen = lists.find((item) => item.id === listId);
    if (!chosen) {
      setSaveError("Choose a list first.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    const giftTitle = title.trim();
    try {
      await addProductGiftFromExtension({
        listId,
        title: giftTitle,
        url: url.trim(),
        priceCents: price && !amazon ? Math.round(Number(price) * 100) : null,
        priceSource: priceTouched ? "OWNER" : price ? "PAGE" : null,
        notes: notes.trim(),
        imageUrl: amazon ? null : imageUrl,
      });
      setAdded({
        recipient: chosen.recipientName,
        list: chosen.name,
        title: giftTitle,
        url: url.trim(),
        listId: chosen.id,
      });
    } catch (err) {
      setSaveError(message(err, "Could not add that gift."));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  let body: ReactNode;
  if (signedIn !== true) {
    body =
      signedIn === null ? (
        <Skeleton />
      ) : (
        <div {...stylex.props(styles.stack)}>
          <h1 {...stylex.props(styles.heading)}>Sign in</h1>
          {authError ? (
            <ErrorBanner
              message={authError}
              onRetry={() => void (authMode === "google" ? continueWithGoogle() : submitPassword())}
            />
          ) : null}
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void continueWithGoogle()}
            {...stylex.props(styles.google)}
          >
            Continue with Google
          </button>
          <p {...stylex.props(styles.or)}>or</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitPassword();
            }}
            {...stylex.props(styles.stack)}
          >
            <label {...stylex.props(styles.label)}>
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                {...stylex.props(styles.control)}
              />
            </label>
            <label {...stylex.props(styles.label)}>
              <span>Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                {...stylex.props(styles.control)}
              />
            </label>
            <button type="submit" disabled={authBusy} {...stylex.props(styles.primary)}>
              Sign in
            </button>
          </form>
        </div>
      );
  } else if (lists === null) {
    body = loadError ? (
      <ErrorBanner message={loadError} onRetry={() => void reload()} />
    ) : (
      <Skeleton />
    );
  } else if (added) {
    body = (
      <div {...stylex.props(styles.confirm)}>
        <CheckIcon />
        <p role="status" {...stylex.props(styles.confirmTitle)}>
          Added to {added.recipient}: {added.list}
        </p>
        <p {...stylex.props(styles.confirmGift)}>{added.title || added.url}</p>
        <button
          type="button"
          onClick={() => openNicelist(`/list?id=${encodeURIComponent(added.listId)}`)}
          {...stylex.props(styles.pill, styles.wide)}
        >
          View list
        </button>
        <button type="button" onClick={() => window.close()} {...stylex.props(styles.primary)}>
          Done
        </button>
      </div>
    );
  } else if (lists.length === 0) {
    body = <Notice title="You don't have a gift list yet." path="/list" />;
  } else if (!product) {
    body = <Notice title="Open a product page to add it" path="/" />;
  } else {
    body = (
      <form
        aria-busy={saving}
        onSubmit={(event) => {
          event.preventDefault();
          void submitGift();
        }}
        {...stylex.props(styles.stack)}
      >
        {amazon ? (
          <div {...stylex.props(styles.card)}>
            <div data-testid="gift-placeholder" aria-hidden="true" {...stylex.props(styles.thumb)}>
              <AvatarMark id="gift" />
            </div>
            <div {...stylex.props(styles.cardCopy)}>
              <p {...stylex.props(styles.cardTitle)}>From Amazon</p>
              <p {...stylex.props(styles.cardSub)}>
                Your link is saved. Add a name so you remember it.
              </p>
            </div>
          </div>
        ) : null}
        {saveError ? <ErrorBanner message={saveError} onRetry={() => void submitGift()} /> : null}
        <label {...stylex.props(styles.label)}>
          <span>List</span>
          <select
            aria-label="List"
            value={listId}
            onChange={(event) => setListId(event.target.value)}
            {...stylex.props(styles.control, styles.select)}
          >
            {lists.map((item) => (
              <option key={item.id} value={item.id}>
                {item.recipientName}: {item.name}
              </option>
            ))}
          </select>
        </label>
        <label {...stylex.props(styles.label)}>
          <span>Title</span>
          <input
            ref={titleRef}
            aria-label="Title"
            value={title}
            placeholder={amazon ? "What is it? e.g. Blue rain jacket" : undefined}
            onChange={(event) => setTitle(event.target.value)}
            {...stylex.props(styles.control)}
          />
        </label>
        <label {...stylex.props(styles.label)}>
          <span>Product link</span>
          <input
            aria-label="Product link"
            required
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            {...stylex.props(styles.control)}
          />
        </label>
        {amazon ? null : (
          <label {...stylex.props(styles.label)}>
            <span>Price</span>
            <input
              aria-label="Price"
              inputMode="decimal"
              value={price}
              onChange={(event) => {
                setPrice(event.target.value);
                setPriceTouched(true);
              }}
              {...stylex.props(styles.control)}
            />
          </label>
        )}
        <label {...stylex.props(styles.label)}>
          <span>Notes (size, color, or variant)</span>
          <input
            aria-label="Notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            {...stylex.props(styles.control)}
          />
        </label>
        <button type="submit" disabled={saving} {...stylex.props(styles.primary)}>
          {saving ? (
            <>
              <span aria-hidden="true" {...stylex.props(styles.spinner)} />
              Adding…
            </>
          ) : (
            "Add gift"
          )}
        </button>
      </form>
    );
  }

  return (
    <Shell signedIn={signedIn === true} onSignOut={() => void signOut()}>
      {body}
    </Shell>
  );
}

function Shell({
  signedIn,
  onSignOut,
  children,
}: {
  signedIn: boolean;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <main {...stylex.props(styles.shell)}>
      <header {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.brand)}>
          <span {...stylex.props(styles.mark)}>
            <BrandMark />
          </span>
          <span {...stylex.props(styles.wordmark)}>Nicelist</span>
        </div>
        {signedIn ? (
          <button type="button" onClick={onSignOut} {...stylex.props(styles.signOut)}>
            Sign out
          </button>
        ) : null}
      </header>
      {children}
    </main>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading" {...stylex.props(styles.stack)}>
      <span {...stylex.props(styles.bone, styles.boneShort)} />
      <span {...stylex.props(styles.bone)} />
      <span {...stylex.props(styles.bone)} />
      <span {...stylex.props(styles.bone, styles.boneTall)} />
    </div>
  );
}

function ErrorBanner({ message: text, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" {...stylex.props(styles.banner)}>
      <p {...stylex.props(styles.bannerText)}>{text}</p>
      <button type="button" onClick={onRetry} {...stylex.props(styles.pill)}>
        Try again
      </button>
    </div>
  );
}

function Notice({ title, path }: { title: string; path: string }) {
  return (
    <div {...stylex.props(styles.stack)}>
      <p {...stylex.props(styles.noticeText)}>{title}</p>
      <button type="button" onClick={() => openNicelist(path)} {...stylex.props(styles.primary)}>
        Open nicelist.co
      </button>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true" {...stylex.props(styles.check)}>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M7 12.5 10.2 16 17 8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
