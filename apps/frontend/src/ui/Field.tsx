"use client";

import { cloneElement, useId, type ReactElement } from "react";
import { Alert } from "@/ui/Alert";
import { Stack } from "@/ui/Stack";
import { Text } from "@/ui/Text";

type ControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactElement<ControlProps>;
}) {
  const autoId = useId();
  const hintId = useId();
  const errorId = useId();
  const id = children.props.id ?? autoId;
  const describedBy =
    [children.props["aria-describedby"], hint ? hintId : undefined, error ? errorId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <Stack>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })}
      {hint ? <Text id={hintId}>{hint}</Text> : null}
      {error ? <Alert id={errorId}>{error}</Alert> : null}
    </Stack>
  );
}
