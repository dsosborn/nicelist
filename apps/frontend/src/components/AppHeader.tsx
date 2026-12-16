"use client";

import { useEffect, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { AvatarPicker } from "@/components/AvatarPicker";
import { useAuth } from "@/hooks/useAuth";
import { fetchMe, setAvatar, updateProfile } from "@/lib/api";
import { clearReturnTo } from "@/lib/returnTo";
import { Avatar } from "@/ui/Avatar";
import { isAvatarId, type AvatarId } from "@/ui/avatars";
import { Button } from "@/ui/Button";
import { Collapsible } from "@/ui/Collapsible";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { Link } from "@/ui/Link";
import { Row } from "@/ui/Row";
import { ui } from "@/ui/styles";

export function AppHeader() {
  const { user, signOut } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [avatarId, setAvatarId] = useState<AvatarId | "">("");
  const [draftAvatar, setDraftAvatar] = useState<AvatarId | "">("");
  const [needsAvatar, setNeedsAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetchMe()
      .then((me) => {
        setDisplayName(me.displayName);
        const chosen = isAvatarId(me.avatarId) ? me.avatarId : "";
        setAvatarId(chosen);
        setDraftAvatar(chosen);
        setNeedsAvatar(!chosen);
      })
      .catch(() => {});
  }, [user]);

  async function saveAvatar(nextId: AvatarId) {
    setSavingAvatar(true);
    setAvatarError("");
    try {
      const next = await setAvatar(nextId);
      const chosen = isAvatarId(next.avatarId) ? next.avatarId : nextId;
      setAvatarId(chosen);
      setDraftAvatar(chosen);
      setNeedsAvatar(false);
      return true;
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Could not save that picture.");
      return false;
    } finally {
      setSavingAvatar(false);
    }
  }

  return (
    <header {...stylex.props(ui.header)}>
      <Link href={user ? "/list" : "/"} variant="brand">
        Nicelist
      </Link>
      {user ? (
        <>
          <Link href="/list">Gift Lists</Link>
          <Link href="/shopping">Shopping Lists</Link>
          <Link href="/friends">Friends</Link>
        </>
      ) : (
        <Link href="/login">Sign in</Link>
      )}
      <Link href="/privacy">Privacy</Link>
      {user ? (
        <Row push>
          {avatarId ? (
            <Avatar name={displayName || "You"} avatarId={avatarId} labelled={false} />
          ) : null}
          <Collapsible
            label={displayName ? `Name: ${displayName}` : "Your name"}
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (next) setDraftAvatar(avatarId);
            }}
          >
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                setAvatarError("");
                try {
                  const next = await updateProfile(displayName);
                  setDisplayName(next.displayName);
                  if (draftAvatar && draftAvatar !== avatarId) {
                    const saved = await saveAvatar(draftAvatar);
                    if (!saved) return;
                  }
                  setOpen(false);
                } catch (err) {
                  setAvatarError(err instanceof Error ? err.message : "Could not save your name.");
                }
              }}
            >
              <Row>
                <Input
                  aria-label="Your display name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
                <Button type="submit">Save</Button>
              </Row>
              {avatarId ? (
                <AvatarPicker
                  label="Your picture"
                  value={draftAvatar}
                  onChange={setDraftAvatar}
                />
              ) : null}
              {avatarError && !needsAvatar ? <p role="alert">{avatarError}</p> : null}
            </form>
          </Collapsible>
          <Button
            variant="quiet"
            onClick={async () => {
              await signOut();
              clearReturnTo();
              window.location.assign("/");
            }}
          >
            Sign out
          </Button>
        </Row>
      ) : null}
      {user && needsAvatar ? (
        <Dialog
          open
          dismissable={false}
          title="Choose a picture"
          description="Pick an illustration for your account."
        >
          <AvatarPicker
            label="Choose a picture"
            value={draftAvatar}
            onChange={setDraftAvatar}
          />
          {avatarError ? <p role="alert">{avatarError}</p> : null}
          <Button
            type="button"
            disabled={!draftAvatar || savingAvatar}
            onClick={() => {
              if (draftAvatar) void saveAvatar(draftAvatar);
            }}
          >
            Use this picture
          </Button>
        </Dialog>
      ) : null}
    </header>
  );
}
