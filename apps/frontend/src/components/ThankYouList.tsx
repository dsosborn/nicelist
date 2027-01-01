"use client";

import { useState } from "react";
import { Alert } from "@/ui/Alert";
import { Avatar } from "@/ui/Avatar";
import { Card } from "@/ui/Card";
import { Checkbox } from "@/ui/Checkbox";
import { Heading } from "@/ui/Heading";
import { Row } from "@/ui/Row";
import { Stack } from "@/ui/Stack";
import {
  dollars,
  type ThankYouGroup,
  type ThankYouList as ThankYouData,
  type ThankYouRow,
} from "@/lib/api";

export function groupHeading(group: ThankYouGroup) {
  return group.kind === "GIVER" ? `From ${group.label}` : group.label;
}

export function rowText(row: ThankYouRow) {
  const count = row.count > 1 ? ` ×${row.count}` : "";
  const chipped = row.amountCents ? `, chipped in ${dollars(row.amountCents)}` : "";
  return `${row.title}${count}${chipped}`;
}

export function ThankYouList({
  data,
  onSetThanked,
}: {
  data: ThankYouData;
  onSetThanked: (groupId: string, thanked: boolean) => Promise<void>;
}) {
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  async function toggle(group: ThankYouGroup, next: boolean) {
    setError("");
    setMarked((current) => ({ ...current, [group.id]: next }));
    try {
      await onSetThanked(group.id, next);
    } catch (err) {
      setMarked((current) => ({ ...current, [group.id]: !next }));
      setError(err instanceof Error ? err.message : "Could not save that.");
    }
  }

  return (
    <Stack as="section">
      <Heading level={2}>Who gave what</Heading>
      {error ? <Alert role="alert">{error}</Alert> : null}
      {data.groups.length === 0 ? <p>No gifts were purchased.</p> : null}
      {data.groups.map((group) => {
        const heading = groupHeading(group);
        return (
          <Card as="section" aria-label={heading} key={group.id}>
            <Row>
              {group.kind === "GIVER" ? (
                <Avatar name={group.label} avatarId={group.avatarId} labelled={false} />
              ) : null}
              <Heading level={3}>{heading}</Heading>
            </Row>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {group.rows.map((row) => (
                <li key={row.id}>{rowText(row)}</li>
              ))}
            </ul>
            {group.thanked !== null ? (
              <Checkbox
                label="Thanked"
                checked={marked[group.id] ?? group.thanked}
                onCheckedChange={(next) => void toggle(group, next)}
              />
            ) : null}
          </Card>
        );
      })}
    </Stack>
  );
}
