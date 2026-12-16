"use client";

import { useEffect, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  fetchFriends,
  removeFriend,
  sendFriendRequest,
  type FriendsView,
} from "@/lib/api";
import { Alert } from "@/ui/Alert";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Container } from "@/ui/Container";
import { Heading } from "@/ui/Heading";
import { Input } from "@/ui/Input";
import { Row } from "@/ui/Row";
import { Stack } from "@/ui/Stack";
import { ui } from "@/ui/styles";

export default function FriendsPage() {
  return (
    <ProtectedRoute>
      <AppHeader />
      <FriendsBody />
    </ProtectedRoute>
  );
}

function FriendsBody() {
  const [view, setView] = useState<FriendsView | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchFriends()
      .then(setView)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load friends."));
  }, []);

  if (error && !view) {
    return (
      <Container as="main">
        <Alert>{error}</Alert>
      </Container>
    );
  }
  if (!view) {
    return (
      <Container as="main">
        <p>Loading…</p>
      </Container>
    );
  }

  return (
    <Container as="main">
      <p {...stylex.props(ui.kicker)}>People</p>
      <Heading>Friends</Heading>
      <p {...stylex.props(ui.lede)}>
        Friends can open the lists you keep to friends.
      </p>
      <Row
        as="form"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          try {
            setView(await sendFriendRequest(email));
            setEmail("");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not send that request.");
          }
        }}
      >
        <label htmlFor="friend-email">Email</label>
        <Input
          id="friend-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Button type="submit">Send request</Button>
      </Row>
      {error ? <Alert>{error}</Alert> : null}
      {view.incoming.length > 0 ? (
        <section>
          <Stack>
            <h2 {...stylex.props(ui.heading)}>Requests for you</h2>
            {view.incoming.map((person) => (
              <Card key={person.userId}>
                <Row>
                  <Avatar name={person.displayName} avatarId={person.avatarId} labelled={false} />
                  <span>{person.displayName}</span>
                  <Button
                    type="button"
                    onClick={async () => setView(await acceptFriendRequest(person.userId))}
                  >
                    Accept
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={async () => setView(await declineFriendRequest(person.userId))}
                  >
                    Decline
                  </Button>
                </Row>
              </Card>
            ))}
          </Stack>
        </section>
      ) : null}
      {view.outgoing.length > 0 ? (
        <section>
          <Stack>
            <h2 {...stylex.props(ui.heading)}>Waiting</h2>
            {view.outgoing.map((person) => (
              <Card key={person.userId}>
                <Row>
                  <Avatar name={person.displayName} avatarId={person.avatarId} labelled={false} />
                  <span>{person.displayName}</span>
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={async () => setView(await cancelFriendRequest(person.userId))}
                  >
                    Cancel
                  </Button>
                </Row>
              </Card>
            ))}
          </Stack>
        </section>
      ) : null}
      <section>
        <Stack>
          <h2 {...stylex.props(ui.heading)}>Friends</h2>
          {view.friends.length === 0 ? (
            <p {...stylex.props(ui.lede)}>No friends yet.</p>
          ) : null}
          {view.friends.map((person) => (
            <Card key={person.userId}>
              <Row>
                <Avatar name={person.displayName} avatarId={person.avatarId} labelled={false} />
                <span>{person.displayName}</span>
                <ConfirmDialog
                  title={`End your friendship with ${person.displayName}?`}
                  description="Friends-only lists on both sides disappear for the other person."
                  confirmLabel="Remove friend"
                  onConfirm={async () => setView(await removeFriend(person.userId))}
                >
                  <Button type="button" variant="quiet">
                    Remove
                  </Button>
                </ConfirmDialog>
              </Row>
            </Card>
          ))}
        </Stack>
      </section>
    </Container>
  );
}
