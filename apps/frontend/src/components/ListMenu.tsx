"use client";

import { useState } from "react";
import { Alert } from "@/ui/Alert";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { Menu } from "@/ui/Menu";
import { Stack } from "@/ui/Stack";
import { createList, type ListSummary } from "@/lib/api";

export function ListMenu({
  lists,
  currentId,
}: {
  lists: ListSummary[];
  currentId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const others = currentId ? lists.filter((item) => item.id !== currentId) : lists;

  const dialog = (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="New list"
      description="Name this list. You can rename it later."
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          try {
            const created = await createList(name.trim() || "My list");
            setOpen(false);
            window.location.assign(`/list?id=${created.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not create that list.");
          }
        }}
      >
        <Stack>
          {error ? <Alert>{error}</Alert> : null}
          <Input
            aria-label="List name"
            placeholder="List name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit">Create gift list</Button>
        </Stack>
      </form>
    </Dialog>
  );

  if (others.length === 0) {
    return (
      <>
        <Button variant="quiet" type="button" onClick={() => setOpen(true)}>
          New list
        </Button>
        {dialog}
      </>
    );
  }

  return (
    <>
      <Menu
        label="Switch list"
        items={[
          ...others.map((item) => ({
            id: item.id,
            label: `${item.recipientName}: ${item.name}`,
            onSelect: () => {
              window.location.assign(`/list?id=${item.id}`);
            },
          })),
          {
            id: "new",
            label: "New list",
            onSelect: () => {
              setTimeout(() => setOpen(true), 0);
            },
          },
        ]}
      />
      {dialog}
    </>
  );
}
