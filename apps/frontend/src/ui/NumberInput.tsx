"use client";

import { IconButton } from "@/ui/IconButton";
import { Input } from "@/ui/Input";
import { Row } from "@/ui/Row";

export function NumberInput({
  label,
  value,
  min = 0,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  function set(next: number) {
    if (Number.isNaN(next)) return;
    const lower = Math.max(min, next);
    onChange(max == null ? lower : Math.min(max, lower));
  }

  return (
    <Row>
      <IconButton
        aria-label={`Decrease ${label}`}
        variant="quiet"
        onClick={() => set(value - 1)}
      >
        −
      </IconButton>
      <Input
        aria-label={label}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(event) => set(Number(event.target.value))}
      />
      <IconButton
        aria-label={`Increase ${label}`}
        variant="quiet"
        onClick={() => set(value + 1)}
      >
        +
      </IconButton>
    </Row>
  );
}
