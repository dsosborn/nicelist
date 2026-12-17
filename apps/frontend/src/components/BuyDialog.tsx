"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/ui/Button";
import { Dialog, DialogDismiss } from "@/ui/Dialog";
import { Field } from "@/ui/Field";
import { Input } from "@/ui/Input";
import { Row } from "@/ui/Row";
import { Switch } from "@/ui/Switch";
import { readProduct, type ShopperGift } from "@/lib/api";
import { creditChoiceOf, myClaimSlot, type CreditChoice } from "@/lib/credit";
import { variantLine, viewOnLabel, type ProductMeta } from "@/lib/productPage";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";
import { colors, radius } from "@/ui/tokens.stylex";

export function giftTitle(gift: { title: string | null; url: string | null }) {
  const title = gift.title?.trim();
  if (title && !/^https?:\/\//i.test(title)) return title;
  return "Gift";
}

export function GiftLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" {...stylex.props(ui.nav)}>
      {viewOnLabel(url)}
    </a>
  );
}

const preview = stylex.create({
  layout: {
    display: "flex",
    alignItems: "flex-start",
    gap: "0.85rem",
  },
  copy: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "0.15rem",
    minWidth: 0,
  },
  image: {
    width: "4.5rem",
    height: "4.5rem",
    objectFit: "cover",
    borderRadius: radius.control,
    backgroundColor: colors.background,
    flexShrink: 0,
  },
});

function httpsImage(value: string | null | undefined) {
  if (!value || !value.startsWith("https://")) return null;
  return value;
}

export function GiftDetails({
  gift,
  onProduct,
}: {
  gift: {
    title: string | null;
    url: string | null;
    color?: string | null;
    size?: string | null;
    image?: string | null;
    imageUrl?: string | null;
  };
  onProduct?: (meta: ProductMeta) => void;
}) {
  const [live, setLive] = useState<ProductMeta | null>(null);
  const onProductRef = useRef(onProduct);
  const reported = useRef(false);
  useEffect(() => {
    onProductRef.current = onProduct;
  }, [onProduct]);
  useEffect(() => {
    const stored = httpsImage(gift.image) || httpsImage(gift.imageUrl);
    const titled = Boolean(gift.title && !/^https?:\/\//i.test(gift.title));
    if ((stored && titled) || !gift.url) return;
    let cancel = false;
    readProduct(gift.url)
      .then((meta) => {
        if (cancel) return;
        setLive(meta);
        if (reported.current || (!meta.image && !meta.title)) return;
        reported.current = true;
        onProductRef.current?.(meta);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [gift.url, gift.image, gift.imageUrl, gift.title]);
  const image = httpsImage(gift.image) || httpsImage(gift.imageUrl) || httpsImage(live?.image);
  const title =
    gift.title && !/^https?:\/\//i.test(gift.title) ? gift.title : live?.title || gift.title;
  const detail = variantLine(gift);
  return (
    <div {...stylex.props(preview.layout)}>
      {image ? (
        // Gift images are already on CloudFront. The static export does not optimize them.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={title || ""} {...stylex.props(preview.image)} />
      ) : null}
      <div {...stylex.props(preview.copy)}>
        <strong>{giftTitle({ title, url: gift.url })}</strong>
        {detail ? <p>{detail}</p> : null}
        {gift.url ? <GiftLink url={gift.url} /> : null}
      </div>
    </div>
  );
}

export function BuyDialog({
  gift,
  note,
  setNote,
  onAnswer,
  onNotYet,
  onClose,
}: {
  gift: ShopperGift;
  note: string;
  setNote: (value: string) => void;
  onAnswer: (bought: boolean, credit: CreditChoice) => void;
  onNotYet?: (credit: CreditChoice) => void;
  onClose: () => void;
}) {
  const link = gift.url;
  const slot = myClaimSlot(gift);
  const [credit, setCredit] = useState(() => creditChoiceOf(slot));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Did you buy it?"
      description={`${giftTitle(gift)} stays reserved until you answer.`}
    >
      <Field label="Note for other shoppers">
        <Input
          id="shopper-note"
          placeholder="getting the blue one"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <Switch
        label="Let them know it's from you, for thank-you notes"
        checked={credit.credit}
        onCheckedChange={(checked) => setCredit({ ...credit, credit: checked })}
      />
      {credit.credit ? (
        <Field label="From" hint="For example, the Smith family">
          <Input
            id="credit-from"
            maxLength={80}
            placeholder={slot?.shopperName || "Your name"}
            value={credit.fromLabel}
            onChange={(event) => setCredit({ ...credit, fromLabel: event.target.value })}
          />
        </Field>
      ) : null}
      <Row>
        {link ? (
          <Button href={link} target="_blank" rel="noreferrer">
            Buy
          </Button>
        ) : null}
        <Button onClick={() => onAnswer(true, credit)}>Yes</Button>
        {onNotYet ? (
          <Button variant="quiet" onClick={() => onNotYet(credit)}>
            Not yet
          </Button>
        ) : (
          <DialogDismiss>
            <Button variant="quiet">Not yet</Button>
          </DialogDismiss>
        )}
      </Row>
    </Dialog>
  );
}
