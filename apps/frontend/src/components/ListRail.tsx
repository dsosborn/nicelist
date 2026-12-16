"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as stylex from "@stylexjs/stylex";
import { createList, type ListSummary, type Visibility } from "@/lib/api";
import { Alert } from "@/ui/Alert";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { Stack } from "@/ui/Stack";
import { ui } from "@/ui/styles";
import { colors, radius } from "@/ui/tokens.stylex";

const NARROW = "@media (max-width: 860px)";

const shortVisibility: Record<Visibility, string> = {
  PUBLIC: "Public",
  FRIENDS: "Friends",
  PRIVATE: "Private",
};

const shell = stylex.create({
  frame: {
    display: "grid",
    gridTemplateColumns: {
      default: "280px minmax(0, 1fr)",
      [NARROW]: "minmax(0, 1fr)",
    },
    gap: {
      default: "2.5rem",
      [NARROW]: "1.5rem",
    },
    width: "100%",
    maxWidth: 1180,
    marginInline: "auto",
    paddingBlock: "1.75rem",
    paddingInline: "1.5rem",
    alignItems: "start",
  },
  rail: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    position: {
      default: "sticky",
      [NARROW]: "static",
    },
    top: "1.25rem",
  },
  title: {
    fontSize: "1.35rem",
    fontWeight: 600,
    letterSpacing: "-0.03em",
    lineHeight: 1.15,
    color: colors.foreground,
  },
  full: {
    width: "100%",
  },
  nav: {
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    margin: 0,
    padding: 0,
  },
  link: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "0.75rem",
    minHeight: 48,
    paddingInline: "0.9rem",
    borderRadius: radius.control,
    textDecoration: "none",
    color: colors.foreground,
    backgroundColor: "transparent",
  },
  current: {
    backgroundColor: colors.surface,
    boxShadow: "0 8px 24px rgba(28, 16, 8, 0.06)",
    fontWeight: 600,
  },
  name: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  meta: {
    flexShrink: 0,
    fontSize: "0.75rem",
    fontWeight: 600,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: colors.accent,
  },
  extra: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
    marginTop: "0.5rem",
    paddingTop: "1rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
  },
  pane: {
    display: "flex",
    flexDirection: "column",
    gap: "1.25rem",
    minWidth: 0,
  },
});

export function ListWorkspace({
  rail,
  children,
}: {
  rail: ReactNode;
  children: ReactNode;
}) {
  return (
    <div id="main" {...stylex.props(shell.frame)}>
      <aside {...stylex.props(shell.rail)}>{rail}</aside>
      <div {...stylex.props(shell.pane)}>{children}</div>
    </div>
  );
}

export function ListRail({
  lists,
  currentId,
  showCreate = true,
  children,
}: {
  lists: ListSummary[];
  currentId?: string;
  showCreate?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  return (
    <>
      <h2 {...stylex.props(shell.title)}>My lists</h2>
      {showCreate ? (
        <button type="button" onClick={() => setOpen(true)} {...stylex.props(ui.quiet, shell.full)}>
          New list
        </button>
      ) : null}
      {lists.length === 0 ? <p {...stylex.props(ui.lede)}>None yet.</p> : null}
      <ul {...stylex.props(shell.nav)}>
        {lists.map((item) => {
          const current = item.id === currentId;
          return (
            <li key={item.id}>
              <Link
                href={`/list?id=${item.id}`}
                aria-current={current ? "page" : undefined}
                {...stylex.props(shell.link, current && shell.current)}
              >
                <span {...stylex.props(shell.name)}>{item.name}</span>
                <span {...stylex.props(shell.meta)}>{shortVisibility[item.visibility]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {children ? <div {...stylex.props(shell.extra)}>{children}</div> : null}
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
              router.push(`/list?id=${created.id}`);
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
    </>
  );
}
