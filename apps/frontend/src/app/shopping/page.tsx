"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import * as stylex from "@stylexjs/stylex";
import { AppHeader } from "@/components/AppHeader";
import { BuyDialog, GiftLink, giftTitle } from "@/components/BuyDialog";
import { creditChanged, myClaimSlot } from "@/lib/credit";
import { variantLine } from "@/lib/productPage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { GiftForm } from "@/components/GiftForm";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ShopperPokeSection } from "@/components/ShopperPokeSection";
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
import {
  addPlannedGift,
  addShoppingPerson,
  askForShoppingIdeas,
  createShoppingList,
  deletePlannedGift,
  deleteShoppingList,
  dollars,
  fetchFriends,
  giftPriceText,
  fetchMyLists,
  fetchShoppingList,
  fetchShoppingLists,
  fetchShoppingPersonLists,
  membershipCopy,
  releaseGift,
  removeShoppingPerson,
  renameShoppingList,
  reserveGift,
  setAgainNextYear,
  setPlannedPurchased,
  setGiftCredit,
  setPurchased,
  setStandingNote,
  startNextSeason,
  thinBands,
  timingCopy,
  type FriendsView,
  type GiftIdea,
  type ListSummary,
  type PriceBand,
  type ShopperGift,
  type ShoppingList,
  type ShoppingPersonListView,
} from "@/lib/api";

export default function ShoppingPage() {
  return (
    <ProtectedRoute>
      <AppHeader  />
      <Suspense fallback={null}>
        <ShoppingGate />
      </Suspense>
    </ProtectedRoute>
  );
}

function ShoppingGate() {
  const id = useSearchParams().get("id");
  return id ? <ShoppingBody shoppingListId={id} /> : <ShoppingListsIndex />;
}

function ShoppingListsIndex() {
  const router = useRouter();
  const [lists, setLists] = useState<{ id: string; name: string }[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchShoppingLists()
      .then(setLists)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load shopping lists."),
      );
  }, []);

  return (
    <Container as="main">
      <p {...stylex.props(ui.kicker)}>Shopping</p>
      <Heading>Shopping lists</Heading>
      <p {...stylex.props(ui.lede)}>
        A shopping list stays private. The people on it cannot see what you are planning.
      </p>
      {error ? <Alert>{error}</Alert> : null}
      {lists.length === 0 ? <p {...stylex.props(ui.lede)}>You don&apos;t have a shopping list yet.</p> : null}
      <Stack>
        {lists.map((item) => (
          <Link key={item.id} href={`/shopping?id=${item.id}`} {...stylex.props(ui.surfaceLink)}>
            {item.name}
          </Link>
        ))}
      </Stack>
      <form
        {...stylex.props(ui.wishField)}
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          try {
            const created = await createShoppingList(name.trim() || "Shopping list");
            router.push(`/shopping?id=${created.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not create that list.");
          }
        }}
      >
        <label htmlFor="shopping-list-name" {...stylex.props(ui.hidden)}>
          Shopping list name
        </label>
        <input
          id="shopping-list-name"
          placeholder="Shopping list name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          {...stylex.props(ui.wishInput)}
        />
        <Button type="submit">Create shopping list</Button>
      </form>
    </Container>
  );
}

type PersonGiftState = {
  lists: ShoppingPersonListView[];
};

function ShoppingBody({ shoppingListId }: { shoppingListId: string }) {
  const [list, setList] = useState<ShoppingList | null>(null);
  const [friends, setFriends] = useState<FriendsView | null>(null);
  const [children, setChildren] = useState<ListSummary[]>([]);
  const [gifts, setGifts] = useState<Record<string, PersonGiftState>>({});
  const [name, setName] = useState("");
  const [personName, setPersonName] = useState("");
  const [error, setError] = useState("");

  const loadPeopleGifts = useCallback(async (people: ShoppingList["people"]) => {
    const entries = await Promise.all(
      people
        .filter((person) => person.refId)
        .map(async (person) => {
          const lists = await fetchShoppingPersonLists(person.id, shoppingListId);
          return [person.id, { lists }] as const;
        }),
    );
    return Object.fromEntries(entries);
  }, [shoppingListId]);

  async function reload() {
    const next = await fetchShoppingList(shoppingListId);
    setList(next);
    setName(next.name);
    setGifts(await loadPeopleGifts(next.people));
  }

  useEffect(() => {
    Promise.all([fetchShoppingList(shoppingListId), fetchFriends(), fetchMyLists()])
      .then(async ([shopping, friendView, lists]) => {
        setList(shopping);
        setName(shopping.name);
        setFriends(friendView);
        setChildren(lists.filter((item) => item.isChild));
        setGifts(await loadPeopleGifts(shopping.people));
      })
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the shopping list.",
        ),
      );
  }, [loadPeopleGifts, shoppingListId]);

  if (error) {
    return (
      <Container as="main" >
        <Alert role="alert" >{error}</Alert>
      </Container>
    );
  }
  if (!list) {
    return (
      <Container as="main" >
        <p>Loading…</p>
      </Container>
    );
  }

  const claimedWishlistCents = Object.values(gifts).reduce((sum, entry) => {
    return (
      sum +
      entry.lists.flatMap((item) => item.gifts).reduce((giftSum, gift) => {
        const mineCount = gift.slots.filter(
          (slot) => slot.mine && slot.status !== "OPEN",
        ).length;
        return giftSum + (gift.price ?? 0) * mineCount;
      }, 0)
    );
  }, 0);
  const totalCents = list.totalCents + claimedWishlistCents;

  return (
    <Container as="main" >
      <p {...stylex.props(ui.kicker)}>Shopping</p>
      <Row>
        <Heading >{list.name}</Heading>
        <Link href="/shopping" {...stylex.props(ui.nav)}>All shopping lists</Link>
      </Row>
      <Row as="form"
        
        onSubmit={async (event) => {
          event.preventDefault();
          setList(await renameShoppingList(name, shoppingListId));
        }}
      >
        <label htmlFor="shopping-name">Shopping list name</label>
        <Input
          id="shopping-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          
         />
        <Button variant="quiet" type="submit" >
          Rename
        </Button>
      </Row>
      <p>Total {dollars(totalCents)}</p>
      {list.lastYearTotalCents ? (
        <p>Last year {dollars(list.lastYearTotalCents)}</p>
      ) : null}
      <Button
        type="button"
        onClick={async () => {
          const next = await startNextSeason();
          setList(next);
          setName(next.name);
          setGifts(await loadPeopleGifts(next.people));
        }}
      >
        Start next season
      </Button>
      {list.history.length ? (
        <section>
          <h2>Last year</h2>
          <ul>
            {list.history.map((item) => (
              <li key={item.id}>
                <span>{item.title}</span>
                {item.price != null ? (
                  <span {...stylex.props(ui.price)}> {dollars(item.price)}</span>
                ) : null}
                {item.againNextYear ? <span> Again</span> : null}
                <Button
                  variant="quiet"
                  type="button"
                  onClick={async () => {
                    await addPlannedGift(item.personId, {
                      kind: "CUSTOM",
                      title: item.title ?? undefined,
                      price: item.price,
                    }, shoppingListId);
                    await reload();
                  }}
                >
                  Copy into this year
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Row as="form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!personName.trim()) return;
          await addShoppingPerson(personName, "NAME", undefined, shoppingListId);
          setPersonName("");
          await reload();
        }}
      >
        <Input
          aria-label="Person with no account"
          placeholder="Add someone, such as Grandpa"
          value={personName}
          onChange={(event) => setPersonName(event.target.value)}
          
         />
        <Button variant="quiet" type="submit" >
          Add name
        </Button>
      </Row>
      <Row >
        {friends?.friends.map((friend) => (
          <Button variant="quiet"
            key={friend.userId}
            type="button"
            
            onClick={async () => {
              await addShoppingPerson(
                friend.displayName,
                "FRIEND",
                friend.userId,
                shoppingListId,
              );
              await reload();
            }}
          >
            <Avatar name={friend.displayName} avatarId={friend.avatarId} labelled={false} />
            Add {friend.displayName}
          </Button>
        ))}
        {children.map((child) => (
          <Button variant="quiet"
            key={child.id}
            type="button"
            
            onClick={async () => {
              await addShoppingPerson(
                child.recipientName,
                "CHILD",
                child.recipientId,
                shoppingListId,
              );
              await reload();
            }}
          >
            <Avatar name={child.recipientName} labelled={false} />
            Add {child.recipientName}
          </Button>
        ))}
      </Row>
      {list.people.map((person) => {
        const personLists = gifts[person.id]?.lists ?? [];
        const personGifts = personLists.flatMap((item) => item.gifts);
        const planned = list.plannedGifts.filter(
          (gift) => gift.personId === person.id,
        );
        const bands = thinBands([...personGifts, ...planned]);
        return (
          <Card as="section" key={person.id} >
            <h2>{person.name}</h2>
            <Row as="form"
              
              onSubmit={async (event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget as HTMLFormElement);
                await setStandingNote(person.id, String(form.get("note") || ""), shoppingListId);
                await reload();
              }}
            >
              <Input
                name="note"
                aria-label={`Note for ${person.name}`}
                defaultValue={person.standingNote || ""}
                placeholder="Size, color to avoid, where to ship"
                
               />
              <Button variant="quiet" type="submit" >
                Save note
              </Button>
            </Row>
            {personLists.map((personList) => {
              const wishlistBands = thinBands(personList.gifts);
              return (
                <Stack as="section" key={personList.id} aria-label={`${person.name}: ${personList.name}`}>
                  {personLists.length > 1 && personList.gifts.length > 0 ? (
                    <h3>{personList.name}</h3>
                  ) : null}
                  <PersonGifts
                    personId={person.id}
                    listId={personList.id}
                    locked={personList.readOnly || personList.revealed}
                    shoppingListId={shoppingListId}
                    gifts={personList.gifts}
                    again={list.againClaimIds}
                    onChange={reload}
                   />
                  {person.kind === "FRIEND" &&
                  !personList.revealed &&
                  !personList.readOnly &&
                  wishlistBands.length > 0 ? (
                    <ShopperPokeSection
                      listId={personList.id}
                      recipientName={person.name}
                      bands={wishlistBands}
                      myPokes={personList.myPokes}
                      onPoked={reload}
                     />
                  ) : null}
                </Stack>
              );
            })}
            <PlannedGifts
              personId={person.id}
              shoppingListId={shoppingListId}
              gifts={planned}
              onChange={reload}
             />
            {bands.length > 0 ? (
              <ShoppingIdeas
                personId={person.id}
                shoppingListId={shoppingListId}
                bands={bands}
                onAdded={reload}
               />
            ) : null}
            <Button variant="quiet"
              type="button"
              
              onClick={async () => {
                await removeShoppingPerson(person.id, shoppingListId);
                await reload();
              }}
            >
              Remove {person.name}
            </Button>
          </Card>
        );
      })}
      <ConfirmDialog
        title="Delete this shopping list?"
        description="This removes the people and private planned gifts. It does not release wishlist claims."
        confirmLabel="Delete shopping list"
        onConfirm={async () => {
          await deleteShoppingList(shoppingListId);
          window.location.assign("/shopping");
        }}
      >
        <Button variant="quiet" type="button" >
          Delete shopping list
        </Button>
      </ConfirmDialog>
    </Container>
  );
}

function PersonGifts({
  personId,
  listId,
  locked,
  shoppingListId,
  gifts,
  again,
  onChange,
}: {
  personId: string;
  listId: string;
  locked: boolean;
  shoppingListId: string;
  gifts: ShopperGift[];
  again: string[];
  onChange: () => Promise<void>;
}) {
  const [pending, setPending] = useState<ShopperGift | null>(null);
  const [note, setNote] = useState("");
  return (
    <>
      {gifts.map((gift) =>
        gift.slots
          .filter((slot) => slot.status === "OPEN" || slot.mine)
          .map((slot) => (
            <Row key={`${listId}-${gift.id}-${slot.index}`} >
              <span>
                {giftTitle(gift)}
                {variantLine(gift) ? ` · ${variantLine(gift)}` : ""}
                {giftPriceText(gift) ? (
                  <span {...stylex.props(ui.price)}> · {giftPriceText(gift)}</span>
                ) : (
                  ""
                )}{" "}
                ·{" "}
                {slot.status === "OPEN"
                  ? "Available"
                  : slot.status === "PURCHASED"
                    ? "Purchased"
                    : "Reserved"}
              </span>
              {slot.status === "OPEN" ? (
                <Button variant="solid"
                  type="button"
                  disabled={locked}
                  onClick={async () => {
                    const updated = await reserveGift(listId, gift.id);
                    setPending(updated);
                    await onChange();
                  }}
                >
                  {"I'll get this"}
                </Button>
              ) : null}
              {slot.mine && slot.status === "RESERVED" ? (
                <Button variant="solid"
                  type="button"
                  
                  onClick={() => setPending(gift)}
                >
                  Did you buy it?
                </Button>
              ) : null}
              {slot.mine && slot.status === "PURCHASED" ? (
                <Button variant="quiet"
                  type="button"
                  
                  onClick={async () => {
                    await setPurchased(listId, gift.id, slot.index, false);
                    await onChange();
                  }}
                >
                  Undo purchased
                </Button>
              ) : null}
              {slot.mine && slot.status !== "OPEN" ? (
                <Button variant="quiet"
                  type="button"
                  
                  onClick={async () => {
                    await releaseGift(listId, gift.id, slot.index);
                    await onChange();
                  }}
                >
                  Release
                </Button>
              ) : null}
              {slot.mine && slot.status === "PURCHASED" && slot.claimId ? (
                <Button variant="quiet"
                  type="button"
                  
                  onClick={async () => {
                    await setAgainNextYear(
                      slot.claimId || "",
                      personId,
                      !again.includes(slot.claimId || ""),
                      gift.title ?? undefined,
                      gift.price,
                      shoppingListId,
                    );
                    await onChange();
                  }}
                >
                  {again.includes(slot.claimId)
                    ? "Saved for next year"
                    : "Again next year"}
                </Button>
              ) : null}
            </Row>
          )),
      )}
      {pending ? (
        <BuyDialog
          gift={pending}
          note={note}
          setNote={setNote}
          onAnswer={async (bought, choice) => {
            const slot = myClaimSlot(pending);
            if (!slot) return;
            await setPurchased(listId, pending.id, slot.index, bought, note, personId);
            if (creditChanged(slot, choice)) {
              await setGiftCredit(listId, pending.id, slot.index, choice.credit, choice.fromLabel);
            }
            setNote("");
            setPending(null);
            await onChange();
          }}
          onNotYet={async (choice) => {
            const slot = myClaimSlot(pending);
            if (slot && creditChanged(slot, choice)) {
              await setGiftCredit(listId, pending.id, slot.index, choice.credit, choice.fromLabel);
            }
            setPending(null);
            await onChange();
          }}
          onClose={async () => {
            setPending(null);
            await onChange();
          }}
         />
      ) : null}
    </>
  );
}

function PlannedGifts({
  personId,
  shoppingListId,
  gifts,
  onChange,
}: {
  personId: string;
  shoppingListId: string;
  gifts: ShoppingList["plannedGifts"];
  onChange: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  return (
    <Stack >
      {error ? <Alert>{error}</Alert> : null}
      {gifts.map((gift) => (
        <Row key={gift.id} >
          <span>
            {giftTitle(gift)}
            {variantLine(gift) ? ` · ${variantLine(gift)}` : ""}{" "}
            {gift.purchased ? "· purchased" : "· still to buy"}{" "}
            {giftPriceText(gift) ? (
              <span {...stylex.props(ui.price)}>{giftPriceText(gift)}</span>
            ) : (
              ""
            )}
            {gift.timingPhrase ? ` · ${timingCopy[gift.timingPhrase]}` : ""}
            {gift.membershipPhrase
              ? ` · ${membershipCopy[gift.membershipPhrase]}`
              : ""}
          </span>
          <GiftLink url={gift.url} />
          <Button variant="quiet"
            type="button"
            
            onClick={async () => {
              await setPlannedPurchased(personId, gift.id, !gift.purchased, shoppingListId);
              await onChange();
            }}
          >
            {gift.purchased ? "Mark not yet" : "Mark purchased"}
          </Button>
          <Button variant="quiet"
            type="button"
            onClick={async () => {
              try {
                await deletePlannedGift(personId, gift.id, shoppingListId);
                await onChange();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not delete that gift.");
              }
            }}
          >
            Delete
          </Button>
        </Row>
      ))}
      <GiftForm
        submitLabel="Add planned gift"
        allowQuantity={false}
        allowBand={false}
        initialKind="CUSTOM"
        onAdd={async (input) => {
          await addPlannedGift(personId, input, shoppingListId);
          await onChange();
        }}
       />
    </Stack>
  );
}

function ShoppingIdeas({
  personId,
  shoppingListId,
  bands,
  onAdded,
}: {
  personId: string;
  shoppingListId: string;
  bands: PriceBand[];
  onAdded: () => Promise<void>;
}) {
  const [ideas, setIdeas] = useState<GiftIdea[]>([]);
  const [message, setMessage] = useState("");
  const labels: Record<PriceBand, string> = {
    UNDER_25: "under $25",
    MID: "$25 to $75",
    OVER_75: "over $75",
  };
  return (
    <Stack >
      <Row >
        {bands.map((band) => (
          <Button variant="quiet"
            key={band}
            type="button"
            
            onClick={async () => {
              const result = await askForShoppingIdeas(personId, band, shoppingListId);
              setIdeas(result.ideas);
              setMessage(result.message || "");
            }}
          >
            Ideas {labels[band]}
          </Button>
        ))}
      </Row>
      {message ? <p>{message}</p> : null}
      {ideas.map((idea) => (
        <Stack key={idea.title} >
          <p>
            {idea.title} · {dollars(idea.price)}
          </p>
          <p>{idea.reason}</p>
          {idea.ratingLine ? <p>{idea.ratingLine}</p> : null}
          <Button variant="quiet"
            type="button"
            
            onClick={async () => {
              await addPlannedGift(personId, {
                kind: idea.kind === "PRODUCT" ? "CUSTOM" : idea.kind,
                title: idea.title,
                price: idea.price,
                timingPhrase: idea.timingPhrase,
                membershipPhrase: idea.membershipPhrase,
              }, shoppingListId);
              await onAdded();
            }}
          >
            Add this idea
          </Button>
        </Stack>
      ))}
    </Stack>
  );
}
