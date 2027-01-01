"use client";

import { useState } from "react";
import { Alert } from "@/ui/Alert";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Row } from "@/ui/Row";
import { Stack } from "@/ui/Stack";
import { Switch } from "@/ui/Switch";
import type { ShopperSlot } from "@/lib/api";
import { creditChoiceOf, creditLockedCopy, type CreditChoice } from "@/lib/credit";

export function CreditControl({
  slot,
  locked,
  onSave,
}: {
  slot: ShopperSlot;
  locked: boolean;
  onSave: (choice: CreditChoice) => Promise<void>;
}) {
  const saved = creditChoiceOf(slot);
  const [credit, setCredit] = useState(saved.credit);
  const [label, setLabel] = useState(saved.fromLabel);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(next: CreditChoice, rollback: () => void) {
    setBusy(true);
    setError("");
    try {
      await onSave(next);
    } catch (err) {
      rollback();
      setError(err instanceof Error ? err.message : "Could not save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack>
      <Switch
        label="Name on their thank-you list"
        checked={credit}
        disabled={locked || busy}
        onCheckedChange={(checked) => {
          setCredit(checked);
          void save({ credit: checked, fromLabel: label }, () => setCredit(!checked));
        }}
      />
      {credit ? (
        <Row as="form"
          onSubmit={(event) => {
            event.preventDefault();
            if (locked || busy) return;
            void save({ credit, fromLabel: label }, () => setLabel(saved.fromLabel));
          }}
        >
          <Input
            aria-label="From (for thank-you notes)"
            maxLength={80}
            placeholder={slot.shopperName || "Your name"}
            value={label}
            disabled={locked || busy}
            onChange={(event) => setLabel(event.target.value)}
          />
          <Button variant="quiet" type="submit" disabled={locked || busy}>
            Save name
          </Button>
        </Row>
      ) : null}
      {locked ? <p>{creditLockedCopy}</p> : null}
      {error ? <Alert role="alert">{error}</Alert> : null}
    </Stack>
  );
}
