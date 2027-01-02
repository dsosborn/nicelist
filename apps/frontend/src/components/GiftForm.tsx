"use client";

import { useRef, useState } from "react";
import { Alert } from "@/ui/Alert";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Collapsible } from "@/ui/Collapsible";
import { Input } from "@/ui/Input";
import { NativeSelect } from "@/ui/NativeSelect";
import { Row } from "@/ui/Row";
import { MembershipRadio, TimingRadio } from "@/components/PhraseRadio";
import { isAmazonUrl } from "@/lib/amazon";
import { bandCopy } from "@/lib/api";
import type {
  GiftInput,
  GiftKind,
  MembershipPhrase,
  PriceBand,
  ProductPreview,
  TimingPhrase,
} from "@/lib/api";

export function BandSelect({
  value,
  onChange,
}: {
  value: PriceBand | "";
  onChange: (value: PriceBand | "") => void;
}) {
  return (
    <Row as="label">
      <span>Budget tier</span>
      <NativeSelect
        aria-label="Budget tier"
        value={value}
        onChange={(event) => onChange(event.target.value as PriceBand | "")}
      >
        <option value="">Not set</option>
        {(Object.keys(bandCopy) as PriceBand[]).map((band) => (
          <option key={band} value={band}>
            {bandCopy[band]}
          </option>
        ))}
      </NativeSelect>
    </Row>
  );
}

const kinds: { id: GiftKind; label: string }[] = [
  { id: "PRODUCT", label: "Product link" },
  { id: "CUSTOM", label: "Custom gift" },
  { id: "EXPERIENCE", label: "Experience" },
  { id: "MEMBERSHIP", label: "Membership" },
];

export function GiftForm({
  onAdd,
  submitLabel = "Add gift",
  allowQuantity = true,
  allowBand = true,
  initialKind = "PRODUCT",
  onPreview,
  initialUrl = "",
}: {
  onAdd: (input: GiftInput) => Promise<void>;
  submitLabel?: string;
  allowQuantity?: boolean;
  allowBand?: boolean;
  initialKind?: GiftKind;
  onPreview?: (url: string) => Promise<ProductPreview>;
  initialUrl?: string;
}) {
  const [kind, setKind] = useState<GiftKind>(initialKind);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState(initialUrl);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [price, setPrice] = useState("");
  const [band, setBand] = useState<PriceBand | "">("");
  const [priceTouched, setPriceTouched] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const latestUrl = useRef(initialUrl.trim());
  const [goal, setGoal] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [showQuantity, setShowQuantity] = useState(false);
  const [timing, setTiming] = useState<TimingPhrase>("ANYTIME");
  const [membership, setMembership] = useState<MembershipPhrase>("ANNUAL");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const amazon = isAmazonUrl(url);

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        {submitLabel}
      </Button>
    );
  }

  return (
    <Card
      as="form"
      aria-describedby={error ? "gift-form-error" : undefined}
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        const trimmedUrl = url.trim();
        const trimmedTitle = title.trim();
        if (kind === "PRODUCT" && !trimmedUrl) {
          setError("A product needs a link.");
          return;
        }
        if (kind !== "PRODUCT" && !trimmedTitle) {
          setError("A title is required.");
          return;
        }
        if (allowQuantity && quantity < 1) {
          setError("Quantity must be at least 1.");
          return;
        }
        try {
          await onAdd({
            kind,
            title: trimmedTitle,
            url: trimmedUrl,
            imageUrl: isAmazonUrl(trimmedUrl) ? null : imageUrl,
            notes: notes.trim(),
            quantity: allowQuantity ? quantity : 1,
            price: price && !isAmazonUrl(trimmedUrl) ? Math.round(Number(price) * 100) : null,
            priceSource: !price ? null : priceTouched ? "OWNER" : prefilled ? "PAGE" : null,
            priceBand: band || null,
            goalCents: kind === "CUSTOM" && goal ? Math.round(Number(goal) * 100) : null,
            timingPhrase: kind === "EXPERIENCE" ? timing : null,
            membershipPhrase: kind === "MEMBERSHIP" ? membership : null,
          });
          setTitle("");
          setUrl("");
          setImageUrl(null);
          setNotes("");
          setPrice("");
          setBand("");
          setPriceTouched(false);
          setPrefilled(false);
          latestUrl.current = "";
          setGoal("");
          setQuantity(1);
          setShowQuantity(false);
          setKind(initialKind);
          setOpen(false);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not add that gift.");
        }
      }}
    >
      <Row role="group" aria-label="Gift type">
        {kinds.map((item) => (
          <Button
            key={item.id}
            type="button"
            variant={kind === item.id ? "solid" : "quiet"}
            aria-pressed={kind === item.id}
            onClick={() => {
              setKind(item.id);
              setError("");
            }}
          >
            {item.label}
          </Button>
        ))}
      </Row>
      {kind === "PRODUCT" ? (
        <Input
          autoFocus
          aria-label="Product link"
          aria-describedby={error ? "gift-form-error" : undefined}
          placeholder="Paste a product link"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            latestUrl.current = event.target.value.trim();
            setImageUrl(null);
            if (prefilled && !priceTouched) setPrice("");
            setPrefilled(false);
          }}
          onBlur={() => {
            const next = url.trim();
            if (!onPreview || !/^https?:\/\//i.test(next)) return;
            const fromAmazon = isAmazonUrl(next);
            void onPreview(next)
              .then((preview) => {
                if (latestUrl.current !== next) return;
                if (preview.url) {
                  setUrl(preview.url);
                  latestUrl.current = preview.url;
                }
                if (preview.title) setTitle((current) => current || preview.title || "");
                if (preview.price && !fromAmazon && !price) {
                  setPrice((preview.price / 100).toFixed(2));
                  setPrefilled(true);
                }
                if (preview.variantNote) {
                  setNotes((current) => current || preview.variantNote || "");
                }
                if (preview.imageUrl && !fromAmazon) setImageUrl(preview.imageUrl);
              })
              .catch(() => {});
          }}
        />
      ) : (
        <Input
          autoFocus
          aria-label="Title"
          aria-describedby={error ? "gift-form-error" : undefined}
          placeholder="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      )}
      {kind === "CUSTOM" ? (
        <Input
          aria-label="Goal amount"
          placeholder="Goal amount, optional"
          inputMode="decimal"
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
        />
      ) : null}
      {imageUrl ? (
        // Gift images are already on CloudFront. The static export does not optimize them.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" style={{ width: "100%", maxHeight: 180, objectFit: "cover" }} />
      ) : null}
      {kind === "EXPERIENCE" ? <TimingRadio value={timing} onChange={setTiming} /> : null}
      {kind === "MEMBERSHIP" ? (
        <MembershipRadio value={membership} onChange={setMembership} />
      ) : null}
      <Collapsible label="More details">
        {kind === "PRODUCT" ? (
          <Input
            aria-label="Title"
            placeholder="Title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        ) : (
          <Input
            aria-label="Link"
            placeholder="Optional link"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        )}
        <Input
          aria-label="Notes"
          placeholder="Notes, such as size or which shop"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
        {amazon ? null : (
          <Input
            aria-label="Price"
            placeholder="Price"
            inputMode="decimal"
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              setPriceTouched(true);
            }}
          />
        )}
        {allowBand ? <BandSelect value={band} onChange={setBand} /> : null}
        {allowQuantity ? (
          showQuantity || quantity !== 1 ? (
            <Row as="label">
              <span>Quantity</span>
              <Input
                aria-label="Quantity"
                type="number"
                min={1}
                max={10}
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
              />
            </Row>
          ) : (
            <Button type="button" variant="quiet" onClick={() => setShowQuantity(true)}>
              Change quantity (1)
            </Button>
          )
        ) : null}
      </Collapsible>
      {error ? <Alert id="gift-form-error">{error}</Alert> : null}
      <Row>
        <Button type="submit">{submitLabel}</Button>
        <Button
          type="button"
          variant="quiet"
          onClick={() => {
            setError("");
            setOpen(false);
          }}
        >
          Cancel
        </Button>
      </Row>
    </Card>
  );
}
