"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import * as stylex from "@stylexjs/stylex";
import { AppHeader } from "@/components/AppHeader";
import { BuyDialog, GiftDetails } from "@/components/BuyDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CreditControl } from "@/components/CreditControl";
import { BandSelect, GiftForm } from "@/components/GiftForm";
import { ListRail, ListWorkspace } from "@/components/ListRail";
import { ThankYouList } from "@/components/ThankYouList";
import {
  MembershipRadio,
  TimingRadio,
  VisibilityRadio,
} from "@/components/PhraseRadio";
import {
  purchasedSummary,
  ShopperPokeSection,
} from "@/components/ShopperPokeSection";
import { useAuth } from "@/hooks/useAuth";
import { isAmazonUrl } from "@/lib/amazon";
import { pickActiveList, rememberActiveList } from "@/lib/activeList";
import { rememberReturnTo } from "@/lib/returnTo";
import { trackTrialEvent } from "@/lib/analytics";
import { creditChanged, myClaimSlot } from "@/lib/credit";
import { setAgentChildSafe } from "@/lib/webmcp";
import { Alert } from "@/ui/Alert";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Container } from "@/ui/Container";
import { Drawer } from "@/ui/Drawer";
import { Heading } from "@/ui/Heading";
import { Input } from "@/ui/Input";
import { Row } from "@/ui/Row";
import { Stack } from "@/ui/Stack";
import { Status } from "@/ui/Status";
import { ui } from "@/ui/styles";
import {
  addChild,
  addGift,
  askForIdeas,
  bandCopy,
  createList,
  deleteGift,
  deleteList,
  dismissPoke,
  bandOf,
  dollars,
  fetchGuestList,
  fetchMyList,
  fetchMyLists,
  fetchReceivedGifts,
  fetchShopList,
  fetchThankYouList,
  inviteCoManager,
  membershipCopy,
  openThankYouList,
  previewProduct,
  rateGift,
  rateSuggestion,
  receiveBalance,
  refundContribution,
  releaseGift,
  removeChild,
  removeCoManager,
  renameList,
  reserveGift,
  revealList,
  rotateShareToken,
  setGiftCredit,
  setListVisibility,
  setPurchased,
  setThanked,
  startContribution,
  startPayoutOnboarding,
  giftPriceText,
  LIST_NOT_FOUND,
  ApiError,
  thinBands,
  watchList,
  timingCopy,
  updateGift,
  type GiftIdea,
  type GuestList,
  type ListSummary,
  type MembershipPhrase,
  type OwnerGift,
  type OwnerList,
  type Poke,
  type PriceBand,
  type ReceivedGift,
  type ShopperGift,
  type ShopperList,
  type ThankYouList as ThankYouData,
  type TimingPhrase,
} from "@/lib/api";

function ListPageInner() {
  const params = useSearchParams();
  const token = params.get("t");
  const id = params.get("id");
  const { user, loading } = useAuth();
  const [childSafe, setChildSafe] = useState(false);
  const [childSafeListId, setChildSafeListId] = useState(id);
  if (childSafeListId !== id) {
    setChildSafeListId(id);
    setChildSafe(false);
  }

  useEffect(() => {
    setAgentChildSafe(childSafe);
    return () => setAgentChildSafe(false);
  }, [childSafe]);

  return (
    <>
      <AppHeader  />
      {token ? (
        <Container as="main" >
          <ShareView token={token} signedIn={!!user} authLoading={loading}  />
        </Container>
      ) : id ? (
        <OwnView id={id} childSafe={childSafe} setChildSafe={setChildSafe}  />
      ) : (
        <ActiveListGate />
      )}
    </>
  );
}

function ActiveListGate() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) {
      rememberReturnTo("/list");
      router.replace("/login");
      return;
    }
    let cancel = false;
    fetchMyLists()
      .then((lists) => {
        if (cancel) return;
        const nextId = pickActiveList(lists);
        if (!nextId) {
          setEmpty(true);
          return;
        }
        router.replace(`/list?id=${nextId}`);
      })
      .catch((err) => {
        if (!cancel) {
          setError(err instanceof Error ? err.message : "Could not load your lists.");
        }
      });
    return () => {
      cancel = true;
    };
  }, [user, loading, router]);

  if (!user && !empty) return <main id="main" {...stylex.props(ui.page)}><p>Loading…</p></main>;
  if (error) return <main id="main" {...stylex.props(ui.page)}><Alert>{error}</Alert></main>;
  if (empty) return <EmptyGiftList />;
  return <main id="main" {...stylex.props(ui.page)}><p>Loading…</p></main>;
}

function EmptyGiftList() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  return (
    <ListWorkspace rail={<ListRail lists={[]} showCreate={false} />}>
      <Stack>
        <p {...stylex.props(ui.kicker)}>Gift list</p>
        <Heading>Start a list</Heading>
        <p {...stylex.props(ui.lede)}>You don&apos;t have a gift list yet.</p>
        {error ? <Alert>{error}</Alert> : null}
        <form
          {...stylex.props(ui.wishField)}
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            try {
              const created = await createList(name.trim() || "My list");
              router.push(`/list?id=${created.id}`);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not create that list.");
            }
          }}
        >
          <label htmlFor="list-name" {...stylex.props(ui.hidden)}>
            List name
          </label>
          <input
            id="list-name"
            placeholder="List name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            {...stylex.props(ui.wishInput)}
          />
          <Button type="submit">Create gift list</Button>
        </form>
      </Stack>
    </ListWorkspace>
  );
}

function OwnView({
  id,
  childSafe,
  setChildSafe,
}: {
  id: string;
  childSafe: boolean;
  setChildSafe: (value: boolean) => void;
}) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [lists, setLists] = useState<ListSummary[]>([]);
  const [list, setList] = useState<OwnerList | null>(null);
  const [missingId, setMissingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [received, setReceived] = useState<ReceivedGift[]>([]);
  const [showRevealedGifts, setShowRevealedGifts] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [thanks, setThanks] = useState<ThankYouData | null>(null);
  const [thanksError, setThanksError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) {
      rememberReturnTo(id ? `/list?id=${id}` : "/list");
      router.replace("/login");
    }
  }, [user, loading, router, id]);

  useEffect(() => {
    if (!user) return;
    let cancel = false;
    (async () => {
      try {
        const mine = await fetchMyLists();
        if (cancel) return;
        setLists(mine);
        const next = await fetchMyList(id);
        if (cancel) return;
        if (!next) {
          setList(null);
          setMissingId(id);
          return;
        }
        setMissingId(null);
        setList(next);
        rememberActiveList(id);
        if (next?.revealedAt) setShowRevealedGifts(true);
        if (next?.revealedAt && !next.isChild) {
          const gifts = await fetchReceivedGifts();
          if (cancel) return;
          setReceived(gifts);
        }
      } catch (err) {
        if (!cancel) setError(err instanceof Error ? err.message : "Could not load the list.");
      }
    })();
    return () => {
      cancel = true;
    };
  }, [user, id, router]);

  // Refetch replaces the list object. Subscribing to that object would loop.
  useEffect(() => {
    if (!list || list.managing || list.id !== id) return;
    const watchedId = list.id;
    let cancel = false;
    const stop = watchList("owner", watchedId, () => {
      void fetchMyList(watchedId).then((next) => {
        if (cancel) return;
        if (next) {
          setList(next);
        } else {
          setList(null);
          setMissingId(watchedId);
        }
      });
    });
    return () => {
      cancel = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list?.id, list?.managing, id]);

  if (!user) return <main id="main" {...stylex.props(ui.page)}><p>Loading…</p></main>;
  if (error) return <main id="main" {...stylex.props(ui.page)}><Alert role="alert" >{error}</Alert></main>;
  if (missingId === id) {
    return (
      <ListWorkspace rail={<ListRail lists={lists} />}>
        <Stack>
          <p {...stylex.props(ui.kicker)}>Gift list</p>
          <Heading>This list wasn&apos;t found.</Heading>
          <p {...stylex.props(ui.lede)}>It may have been deleted, or it isn&apos;t one you manage.</p>
          {lists.length > 0 ? (
            <Button variant="solid" href="/list">
              Open my lists
            </Button>
          ) : null}
        </Stack>
      </ListWorkspace>
    );
  }
  if (!list || list.id !== id) {
    return (
      <ListWorkspace rail={<ListRail lists={lists} currentId={id} />}>
        <p>Loading…</p>
      </ListWorkspace>
    );
  }

  const showClaims = !childSafe && (list.managing || !!list.revealedAt);
  const showThanks = !childSafe && !!list.revealedAt;
  const shownThanks = showThanks && thanks?.listId === list.id ? thanks : null;
  const bands = thinBands(list.gifts);

  return (
    <ListWorkspace
      rail={
        <ListRail lists={lists} currentId={list.id}>
          {childSafe ? null : (
            <ChildControls
              stacked
              onAdd={async (name) => {
                const child = await addChild(name);
                window.location.assign(`/list?id=${child.id}`);
              }}
            />
          )}
        </ListRail>
      }
    >
      <Row>
        <Heading>{list.name}</Heading>
        <Row push>
          <CopyShareButton token={list.shareToken} />
          <Drawer
            title="Settings"
            description="Who can open this list, its name, and when the surprise ends."
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            trigger={
              <Button variant="quiet" type="button">
                Settings
              </Button>
            }
          >
            <Stack>
              <VisibilityRadio
                value={list.visibility}
                onChange={async (visibility) =>
                  setList({ ...list, ...(await setListVisibility(list.id, visibility)) })
                }
              />
              <RenameControl
                name={list.name}
                onSave={async (name) =>
                  setList({ ...list, ...(await renameList(list.id, name)) })
                }
              />
              <Button
                variant="quiet"
                type="button"
                onClick={async () =>
                  setList({ ...list, ...(await rotateShareToken(list.id)) })
                }
              >
                Replace link
              </Button>
              {list.isChild ? (
                <Button
                  variant="quiet"
                  type="button"
                  onClick={() => setChildSafe(!childSafe)}
                >
                  {childSafe ? "Show the parent view" : "Show the view a child would see"}
                </Button>
              ) : null}
              {list.isChild && !childSafe ? (
                <CoManagerSection
                  list={list}
                  currentUserId={user.userId}
                  onChanged={async () => {
                    const next = await fetchMyList(list.id);
                    if (next) setList(next);
                  }}
                  onRemovedChild={() => router.push("/list")}
                />
              ) : null}
              {!list.revealedAt ? (
                <ConfirmDialog
                  title="Reveal this list?"
                  description="You will see how many gifts were purchased. New reservations stop."
                  confirmLabel="Reveal"
                  onConfirm={async () => {
                    const revealed = await revealList(list.id);
                    setList(revealed);
                    setShowRevealedGifts(false);
                    setSettingsOpen(false);
                    if (!revealed.isChild) setReceived(await fetchReceivedGifts());
                  }}
                >
                  <Button variant="quiet" type="button">
                    Reveal
                  </Button>
                </ConfirmDialog>
              ) : null}
              <ConfirmDialog
                title="Delete this list?"
                description="This removes the list, every gift, every reservation, and every poke on it."
                confirmLabel="Delete list"
                onConfirm={async () => {
                  await deleteList(list.id);
                  router.push("/list");
                }}
              >
                <Button variant="quiet" type="button">
                  Delete list
                </Button>
              </ConfirmDialog>
            </Stack>
          </Drawer>
        </Row>
      </Row>
      <p {...stylex.props(ui.lede)}>
        {list.isChild
          ? `This is ${list.recipientName}'s list. People can mark gifts as taken, and ${list.recipientName} will not see that.`
          : "People can mark gifts as taken, and you will not see that until you reveal the list."}
      </p>
      {list.revealedAt ? (
        <Card as="section" >
          <p>{purchasedSummary(list)}</p>
          {!showRevealedGifts ? (
            <Button variant="solid"
              type="button"
              
              onClick={() => setShowRevealedGifts(true)}
            >
              See which gifts were purchased
            </Button>
          ) : null}
          {showThanks ? (
            list.thanksOpenedAt ? (
              <Button
                variant="quiet"
                type="button"
                onClick={async () => {
                  setThanksError("");
                  try {
                    setThanks(await fetchThankYouList(list.id));
                  } catch (err) {
                    setThanksError(err instanceof Error ? err.message : "Could not load the thank-you list.");
                  }
                }}
              >
                See who gave what
              </Button>
            ) : (
              <ConfirmDialog
                title="See who gave what?"
                description="This shows givers' names, for thank-you notes. After you open it, givers can't switch their name off."
                confirmLabel="Show names"
                keepLabel="Not now"
                onConfirm={async () => {
                  const opened = await openThankYouList(list.id);
                  setList({ ...list, thanksOpenedAt: opened.openedAt });
                  setThanks(opened);
                }}
              >
                <Button variant="quiet" type="button">
                  See who gave what
                </Button>
              </ConfirmDialog>
            )
          ) : null}
          {thanksError ? <Alert role="alert">{thanksError}</Alert> : null}
        </Card>
      ) : null}
      {shownThanks ? (
        <ThankYouList
          data={shownThanks}
          onSetThanked={(groupId, thanked) => setThanked(list.id, groupId, thanked)}
        />
      ) : null}
      {!list.revealedAt || showRevealedGifts ? (
        <ul
          style={{
            listStyle: "none",
            display: "flex",
            flexDirection: "column",
            gap: "0.75rem",
          }}
        >
          {list.gifts.map((gift) => (
            <OwnerGiftCard
              key={gift.id}
              list={list}
              gift={gift}
              showClaims={showClaims}
              onReload={async () => {
                const next = await fetchMyList(list.id);
                if (next) setList(next);
              }}
             />
          ))}
        </ul>
      ) : null}
      {list.gifts.length === 0 ? (
        <p>Add a product link, a custom gift, an experience, or a membership.</p>
      ) : null}
      {!list.revealedAt && !list.readOnly ? (
        <GiftForm
          onPreview={previewProduct}
          onAdd={async (input) => {
            await addGift(list.id, input);
            const next = await fetchMyList(list.id);
            if (next) setList(next);
          }}
         />
      ) : null}
      {list.readOnly ? <p>This season is read-only.</p> : null}
      {!childSafe && (bands.length > 0 || list.pokes.length > 0) ? (
        <Ideas
          listId={list.id}
          bands={bands}
          pokes={list.pokes}
          onChanged={async () => {
            const next = await fetchMyList(list.id);
            if (next) setList(next);
          }}
         />
      ) : null}
      {!childSafe && list.revealedAt && !list.managing ? (
        <Ratings
          gifts={received}
          listId={list.id}
          onRated={async () => setReceived(await fetchReceivedGifts())}
         />
      ) : null}
    </ListWorkspace>
  );
}

const previewSaves = new Set<string>();

function PriceLine({ gift }: { gift: Parameters<typeof giftPriceText>[0] }) {
  const text = giftPriceText(gift);
  return text ? <p>{text}</p> : null;
}

function saveGiftPreview(
  listId: string,
  gift: OwnerGift,
  meta: { title: string | null; price: number | null; image: string | null },
) {
  const key = `${listId}:${gift.id}`;
  if (previewSaves.has(key)) return;
  previewSaves.add(key);
  const amazon = isAmazonUrl(gift.url);
  const pagePrice = !amazon && gift.price == null ? meta.price : null;
  void updateGift(listId, gift.id, {
    title: gift.title || meta.title || undefined,
    url: gift.url || undefined,
    notes: gift.notes || undefined,
    price: gift.price ?? pagePrice,
    priceSource: gift.price != null ? gift.priceSource : pagePrice != null ? "PAGE" : null,
    quantity: gift.quantity,
    timingPhrase: gift.timingPhrase,
    membershipPhrase: gift.membershipPhrase,
    image: amazon ? null : meta.image,
  }).catch(() => {
    previewSaves.delete(key);
  });
}

function OwnerGiftCard({
  list,
  gift,
  showClaims,
  onReload,
}: {
  list: OwnerList;
  gift: OwnerGift;
  showClaims: boolean;
  onReload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(gift.title || "");
  const [url, setUrl] = useState(gift.url || "");
  const [notes, setNotes] = useState(gift.notes || "");
  const [price, setPrice] = useState(
    gift.price != null ? (gift.price / 100).toFixed(2) : "",
  );
  const [band, setBand] = useState<PriceBand | "">(
    gift.priceBand && gift.priceBand !== bandOf(gift.price) ? gift.priceBand : "",
  );
  const [quantity, setQuantity] = useState(gift.quantity);
  const [timing, setTiming] = useState<TimingPhrase>(
    gift.timingPhrase || "ANYTIME",
  );
  const [membership, setMembership] = useState<MembershipPhrase>(
    gift.membershipPhrase || "ANNUAL",
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState<ShopperGift | null>(null);
  const [shopperNote, setShopperNote] = useState("");

  const asShopperGift: ShopperGift = {
    id: gift.id,
    listId: gift.listId,
    kind: gift.kind,
    title: gift.title,
    url: gift.url,
    imageUrl: gift.imageUrl,
    price: gift.price,
    priceSource: gift.priceSource,
    priceBand: gift.priceBand,
    goalCents: gift.goalCents,
    notes: gift.notes,
    quantity: gift.quantity,
    timingPhrase: gift.timingPhrase,
    membershipPhrase: gift.membershipPhrase,
    color: gift.color,
    size: gift.size,
    variants: gift.variants ?? [],
    image: gift.image,
    createdAt: gift.createdAt,
    slots: gift.shopperSlots ?? [],
    openCount: gift.openCount ?? 0,
    contributedCents: gift.contributedCents,
    netCents: gift.netCents,
    contributors: gift.contributors,
  };

  return (
    <Card as="li" >
      <GiftDetails
        gift={gift}
        onProduct={
          list.revealedAt ? undefined : (meta) => saveGiftPreview(list.id, gift, meta)
        }
      />
      {gift.notes ? <p>{gift.notes}</p> : null}
      <PriceLine gift={gift} />
      {gift.goalCents ? <p>Goal {dollars(gift.goalCents)}</p> : null}
      {showClaims && list.revealedAt && gift.contributedCents ? (
        <section>
          <p>Received {dollars(gift.contributedCents)}</p>
          <Button
            variant="quiet"
            type="button"
            onClick={async () => {
              const url = await startPayoutOnboarding();
              window.location.assign(url);
            }}
          >
            Connect a payout account
          </Button>
          <Button
            type="button"
            onClick={async () => {
              await receiveBalance(list.id);
              await onReload();
            }}
          >
            Receive the balance
          </Button>
        </section>
      ) : null}
      {gift.quantity > 1 ? <p>Quantity: {gift.quantity}</p> : null}
      {gift.timingPhrase ? <p>{timingCopy[gift.timingPhrase]}</p> : null}
      {gift.membershipPhrase ? (
        <p>{membershipCopy[gift.membershipPhrase]}</p>
      ) : null}
      {showClaims && list.revealedAt && !list.managing
        ? gift.slots?.map((slot) => (
            <Status tone={slot.status === "PURCHASED" ? "bought" : "open"}
              key={slot.index}
              
            >
              {slot.status === "PURCHASED" ? "Purchased" : "Still open"}
            </Status>
          ))
        : null}
      {showClaims && list.managing ? (
        <>
          {gift.shopperSlots?.map((slot) => (
            <Status tone={slot.status === "OPEN"
                  ? "open"
                  : slot.status === "PURCHASED"
                    ? "bought"
                    : "taken"}
              key={slot.index}
              
            >
              {slot.status === "OPEN" ? (
                "Available"
              ) : (
                <ClaimLine
                  verb={slot.status === "PURCHASED" ? "Bought" : "Taken"}
                  name={slot.shopperName || "Someone"}
                  avatarId={slot.avatarId}
                  note={slot.shopperNote}
                />
              )}
            </Status>
          ))}
          <Row >
            {gift.shopperSlots?.some((slot) => slot.status === "OPEN") ? (
              <Button variant="solid"
                type="button"
                
                onClick={async () => {
                  const updated = await reserveGift(list.id, gift.id);
                  setPending(updated);
                  await onReload();
                }}
              >
                {"I'll get this"}
              </Button>
            ) : null}
            {gift.shopperSlots
              ?.filter((slot) => slot.mine && slot.status !== "OPEN")
              .map((slot) => (
                <Row as="span" key={slot.index} >
                  {slot.status === "RESERVED" ? (
                    <Button variant="solid"
                      type="button"
                      
                      onClick={() => setPending(asShopperGift)}
                    >
                      Did you buy it?
                    </Button>
                  ) : (
                    <Button variant="quiet"
                      type="button"
                      
                      onClick={async () => {
                        await setPurchased(list.id, gift.id, slot.index, false);
                        await onReload();
                      }}
                    >
                      Undo purchased
                    </Button>
                  )}
                  <Button variant="quiet"
                    type="button"
                    
                    onClick={async () => {
                      await releaseGift(list.id, gift.id, slot.index);
                      await onReload();
                    }}
                  >
                    Release
                  </Button>
                </Row>
              ))}
          </Row>
          {gift.shopperSlots
            ?.filter((slot) => slot.mine && slot.status !== "OPEN")
            .map((slot) => (
              <CreditControl
                key={`${slot.index}:${slot.credit}:${slot.fromLabel}`}
                slot={slot}
                locked={!!list.thanksOpenedAt}
                onSave={async (choice) => {
                  await setGiftCredit(list.id, gift.id, slot.index, choice.credit, choice.fromLabel);
                  await onReload();
                }}
              />
            ))}
        </>
      ) : null}
      {editing ? (
        <Stack as="form"
          
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const priceCents =
              price && !isAmazonUrl(url) ? Math.round(Number(price) * 100) : null;
            try {
              await updateGift(list.id, gift.id, {
                title,
                url,
                notes,
                quantity,
                price: priceCents,
                priceSource:
                  priceCents == null ? null : priceCents === gift.price ? gift.priceSource : "OWNER",
                priceBand: band || null,
                timingPhrase: gift.kind === "EXPERIENCE" ? timing : null,
                membershipPhrase:
                  gift.kind === "MEMBERSHIP" ? membership : null,
              });
              setEditing(false);
              await onReload();
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Could not save gift.",
              );
            }
          }}
        >
          <Input
            aria-label="Edit title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Title"
            
           />
          <Input
            aria-label="Edit link"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="Link"
            
           />
          <Input
            aria-label="Edit notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notes"
            
           />
          {isAmazonUrl(url) ? null : (
            <Input
              aria-label="Edit price"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="Price"
            />
          )}
          <BandSelect value={band} onChange={setBand} />
          <Row as="label" >
            <span>Quantity</span>
            <Input
              aria-label="Edit quantity"
              type="number"
              min={1}
              max={10}
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              
             />
          </Row>
          {gift.kind === "EXPERIENCE" ? (
            <TimingRadio value={timing} onChange={setTiming}  />
          ) : null}
          {gift.kind === "MEMBERSHIP" ? (
            <MembershipRadio value={membership} onChange={setMembership}  />
          ) : null}
          {error ? (
            <Alert role="alert" >
              {error}
            </Alert>
          ) : null}
          <Row >
            <Button variant="solid" type="submit" >
              Save gift
            </Button>
            <Button variant="quiet"
              type="button"
              
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </Row>
        </Stack>
      ) : null}
      <Row >
        {!editing ? (
          <Button variant="quiet"
            type="button"
            
            onClick={() => setEditing(true)}
          >
            Edit gift
          </Button>
        ) : null}
        <ConfirmDialog
          title="Delete this gift?"
          description="This also removes its reservation."
          confirmLabel="Delete gift"
          onConfirm={async () => {
            await deleteGift(list.id, gift.id);
            await onReload();
          }}
        >
          <Button variant="quiet" type="button" >
            Delete gift
          </Button>
        </ConfirmDialog>
      </Row>
      {pending ? (
        <BuyDialog
          gift={pending}
          note={shopperNote}
          setNote={setShopperNote}
          onAnswer={async (bought, choice) => {
            const slot = myClaimSlot(pending);
            if (!slot) return;
            await setPurchased(
              list.id,
              pending.id,
              slot.index,
              bought,
              shopperNote,
            );
            if (creditChanged(slot, choice)) {
              await setGiftCredit(list.id, pending.id, slot.index, choice.credit, choice.fromLabel);
            }
            setShopperNote("");
            setPending(null);
            await onReload();
          }}
          onNotYet={async (choice) => {
            const slot = myClaimSlot(pending);
            if (slot && creditChanged(slot, choice)) {
              await setGiftCredit(list.id, pending.id, slot.index, choice.credit, choice.fromLabel);
            }
            setPending(null);
            await onReload();
          }}
          onClose={async () => {
            setPending(null);
            await onReload();
          }}
         />
      ) : null}
    </Card>
  );
}

function shareHref(token: string) {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/list?t=${token}`;
}

function CopyShareButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="quiet"
      type="button"
      onClick={async () => {
        await navigator.clipboard?.writeText(shareHref(token));
        trackTrialEvent("copy_share_link");
        setCopied(true);
      }}
    >
      {copied ? "Link copied" : "Share"}
    </Button>
  );
}

function RenameControl({
  name,
  onSave,
}: {
  name: string;
  onSave: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  return (
    <Row as="form"
      
      onSubmit={(event) => {
        event.preventDefault();
        onSave(value);
      }}
    >
      <label htmlFor="list-name">List name</label>
      <Input
        id="list-name"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        
       />
      <Button variant="quiet" type="submit" >
        Save name
      </Button>
    </Row>
  );
}

function Ideas({
  listId,
  bands,
  pokes,
  onChanged,
}: {
  listId: string;
  bands: PriceBand[];
  pokes: Poke[];
  onChanged: () => Promise<void>;
}) {
  const [ideas, setIdeas] = useState<GiftIdea[]>([]);
  const [message, setMessage] = useState("");
  const labels: Record<PriceBand, string> = {
    UNDER_25: "under $25",
    MID: "$25 to $75",
    OVER_75: "over $75",
  };
  return (
    <Card as="section" >
      {bands.includes("UNDER_25") ? (
        <p>A few cheaper ideas are available.</p>
      ) : null}
      {pokes.map((poke) => (
        <Row key={poke.id} >
          <Avatar name={poke.senderName} avatarId={poke.avatarId} labelled={false} />
          <p>
            {poke.senderName} poked you for more ideas {bandCopy[poke.band]}
          </p>
          <Button variant="quiet"
            type="button"
            
            onClick={async () => {
              const result = await askForIdeas(listId, poke.band);
              setIdeas(result.ideas);
              setMessage(result.message || "");
            }}
          >
            Ideas {labels[poke.band]}
          </Button>
          <Button variant="quiet"
            type="button"
            
            onClick={async () => {
              await dismissPoke(listId, poke.id);
              await onChanged();
            }}
          >
            Dismiss
          </Button>
        </Row>
      ))}
      <Row >
        {bands.map((band) => (
          <Button variant="quiet"
            key={band}
            type="button"
            
            onClick={async () => {
              const result = await askForIdeas(listId, band);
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
              await addGift(listId, {
                kind: idea.kind === "PRODUCT" ? "CUSTOM" : idea.kind,
                title: idea.title,
                price: idea.price,
                timingPhrase: idea.timingPhrase,
                membershipPhrase: idea.membershipPhrase,
              });
              await onChanged();
            }}
          >
            Add this idea
          </Button>
        </Stack>
      ))}
    </Card>
  );
}

function Ratings({
  gifts,
  listId,
  onRated,
}: {
  gifts: ReceivedGift[];
  listId: string;
  onRated: () => Promise<void>;
}) {
  if (!gifts.length) return null;
  return (
    <Card as="section" >
      <h2>Rate what you received</h2>
      {gifts.map((gift) => (
        <Stack key={gift.id} >
          <p>
            {gift.title}
            {gift.stars != null
              ? ` · Rated ${gift.stars} star${gift.stars === 1 ? "" : "s"}`
              : ""}
          </p>
          {gift.ratingLine ? <p>{gift.ratingLine}</p> : null}
          <Row >
            {[1, 2, 3, 4, 5].map((stars) => (
              <Button variant={gift.stars === stars ? "solid" : "quiet"}
                key={stars}
                type="button"
                aria-pressed={gift.stars === stars}
                
                onClick={async () => {
                  if (gift.source === "SUGGESTION") {
                    await rateSuggestion(gift.id, stars);
                  } else {
                    await rateGift(listId, gift.id, stars);
                  }
                  await onRated();
                }}
              >
                {stars} star{stars === 1 ? "" : "s"}
              </Button>
            ))}
          </Row>
        </Stack>
      ))}
    </Card>
  );
}

function ChildControls({
  onAdd,
  stacked = false,
}: {
  onAdd: (name: string) => Promise<void>;
  stacked?: boolean;
}) {
  const [name, setName] = useState("");
  const fields = (
    <>
      <Input
        aria-label="Child's name"
        placeholder="Add a child"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button variant="quiet" type="submit">
        Add child
      </Button>
    </>
  );
  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    await onAdd(name);
    setName("");
  };
  if (stacked) {
    return (
      <Stack as="form" onSubmit={onSubmit}>
        {fields}
      </Stack>
    );
  }
  return (
    <Row as="form" onSubmit={onSubmit}>
      {fields}
    </Row>
  );
}

function CoManagerSection({
  list,
  currentUserId,
  onChanged,
  onRemovedChild,
}: {
  list: OwnerList;
  currentUserId: string;
  onChanged: () => Promise<void>;
  onRemovedChild: () => void;
}) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const coManagers = list.managers.filter(
    (person) => person.userId !== currentUserId,
  );
  return (
    <Card as="section" >
      <h2>Managing {list.recipientName}</h2>
      <Row as="form"
        
        onSubmit={async (event) => {
          event.preventDefault();
          await inviteCoManager(list.recipientId, email);
          setMessage("Invited.");
          setEmail("");
          await onChanged();
        }}
      >
        <Input
          aria-label="Co-manager email"
          type="email"
          placeholder="Invite another adult"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          
         />
        <Button variant="quiet" type="submit" >
          Invite co-manager
        </Button>
        {message ? <p>{message}</p> : null}
      </Row>
      {coManagers.map((person) => (
        <Row key={person.userId} >
          <Avatar name={person.displayName} avatarId={person.avatarId} labelled={false} />
          <span>{person.displayName}</span>
          <ConfirmDialog
            title={`Remove ${person.displayName} as a co-manager?`}
            description={`They will no longer edit ${list.recipientName}'s list or see claims on it.`}
            confirmLabel="Remove co-manager"
            onConfirm={async () => {
              await removeCoManager(list.recipientId, person.userId);
              await onChanged();
            }}
          >
            <Button variant="quiet" type="button" >
              Remove co-manager
            </Button>
          </ConfirmDialog>
        </Row>
      ))}
      <ConfirmDialog
        title={`Remove ${list.recipientName}?`}
        description={`This removes ${list.recipientName}'s list, every gift, every reservation, and every poke on it.`}
        confirmLabel={`Remove ${list.recipientName}`}
        onConfirm={async () => {
          await removeChild(list.recipientId);
          onRemovedChild();
        }}
      >
        <Button variant="quiet" type="button" >
          Remove {list.recipientName}
        </Button>
      </ConfirmDialog>
    </Card>
  );
}

function ShareView({
  token,
  signedIn,
  authLoading,
}: {
  token: string;
  signedIn: boolean;
  authLoading: boolean;
}) {
  const router = useRouter();
  const [guest, setGuest] = useState<GuestList | null>(null);
  const [shop, setShop] = useState<ShopperList | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<ShopperGift | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (authLoading) return;
    let cancel = false;
    (async () => {
      try {
        setNotFound(false);
        setError("");
        setGuest(null);
        setShop(null);
        if (signedIn) {
          const next = await fetchShopList(token);
          if (cancel) return;
          if (next) {
            setShop(next);
            return;
          }
          const mine = await fetchMyLists().catch(() => [] as ListSummary[]);
          if (cancel) return;
          const own = mine.find((item) => item.shareToken === token);
          if (own && !own.isChild) {
            router.replace(`/list?id=${own.id}`);
            return;
          }
          setNotFound(true);
        } else {
          const next = await fetchGuestList(token);
          if (cancel) return;
          if (!next) {
            rememberReturnTo(`/list?t=${token}`);
            router.replace("/login");
            return;
          }
          setGuest(next);
        }
      } catch (err) {
        if (cancel) return;
        if (err instanceof ApiError && err.message === LIST_NOT_FOUND) {
          setNotFound(true);
          return;
        }
        setError(err instanceof Error ? err.message : LIST_NOT_FOUND);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [token, signedIn, authLoading, router]);

  // Refetch replaces the shop object. Subscribing to that object would loop.
  useEffect(() => {
    if (!shop) return;
    return watchList("shopper", shop.id, () => {
      void fetchShopList(token).then((next) => {
        if (next) setShop(next);
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop?.id, token]);

  if (error) return <Alert role="alert" >{error}</Alert>;
  if (notFound) return <p>This list wasn&apos;t found.</p>;
  const list = signedIn ? shop : guest;
  if (!list) return <p>Loading…</p>;

  const shopperThinBands =
    signedIn && shop
      ? thinBands(shop.gifts)
      : [];

  return (
    <>
      <Heading >{list.name}</Heading>
      <Row>
        <Avatar name={list.recipientName} avatarId={list.recipientAvatarId} labelled={false} />
        <p>{`${list.recipientName}'s list`}</p>
      </Row>
      {"commissionDisclosure" in list && list.commissionDisclosure ? (
        <p>Nicelist may earn a commission when you buy through a partner link.</p>
      ) : null}
      {"openCount" in list ? <p>{list.openCount} still open</p> : null}
      <ul
        style={{
          listStyle: "none",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem",
        }}
      >
        {(signedIn ? shop?.gifts ?? [] : guest?.gifts ?? []).map((gift) => (
          <Card as="li" id={`gift-${gift.id}`} key={gift.id} >
            <GiftDetails gift={gift} />
            {gift.notes ? <p>{gift.notes}</p> : null}
            <PriceLine gift={gift} />
            {gift.goalCents ? (
              <p>
                Goal {dollars(gift.goalCents)}
                {gift.contributedCents ? `, ${dollars(gift.contributedCents)} in` : ""}
              </p>
            ) : null}
            {"contributors" in gift && gift.contributors
              ? gift.contributors.map((person) => (
                  <p key={person.id}>
                    {person.displayName} {dollars(person.amountCents)}
                    {person.mine ? (
                      <Button
                        variant="quiet"
                        type="button"
                        onClick={async () => {
                          if (!shop) return;
                          await refundContribution(shop.id, person.id);
                          const next = await fetchShopList(token);
                          if (next) setShop(next);
                        }}
                      >
                        Refund
                      </Button>
                    ) : null}
                  </p>
                ))
              : null}
            {"goalCents" in gift && gift.goalCents && shop && !shop.revealed ? (
              <Button
                type="button"
                onClick={async () => {
                  const raw = window.prompt("How much would you like to chip in?");
                  const cents = raw ? Math.round(Number(raw) * 100) : 0;
                  if (!cents) return;
                  const url = await startContribution(shop.id, gift.id, cents);
                  window.location.assign(url);
                }}
              >
                Chip in
              </Button>
            ) : null}
            {gift.timingPhrase ? <p>{timingCopy[gift.timingPhrase]}</p> : null}
            {gift.membershipPhrase ? (
              <p>{membershipCopy[gift.membershipPhrase]}</p>
            ) : null}
            {"openCount" in gift && "reservedCount" in gift ? (
              <>
                <p>
                  {gift.openCount} open, {gift.reservedCount} reserved,{" "}
                  {gift.purchasedCount} purchased
                </p>
                {gift.url ? (
                  <Button variant="quiet"
                    href={gift.url}
                    target="_blank"
                    rel="noreferrer"
                    
                  >
                    Buy
                  </Button>
                ) : null}
              </>
            ) : null}
            {"slots" in gift ? (
              <>
                {gift.quantity > 1 ? (
                  <p>{gift.openCount} still open</p>
                ) : null}
                {gift.slots.map((slot) => (
                  <Status tone={slot.status === "OPEN"
                        ? "open"
                        : slot.status === "PURCHASED"
                          ? "bought"
                          : "taken"}
                    key={slot.index}
                    
                  >
                    {slot.status === "OPEN" ? (
                      "Available"
                    ) : (
                      <ClaimLine
                        verb={slot.status === "PURCHASED" ? "Bought" : "Taken"}
                        name={slot.shopperName || "Someone"}
                        avatarId={slot.avatarId}
                        note={slot.shopperNote}
                      />
                    )}
                  </Status>
                ))}
              </>
            ) : null}
            {("slots" in gift
              ? gift.slots.some((slot) => slot.status === "OPEN") &&
                !shop?.revealed
              : gift.openCount > 0) ? (
              <Button variant="solid"
                type="button"
                
                onClick={async () => {
                  if (!signedIn || !shop) {
                    rememberReturnTo(`/list?t=${token}#gift-${gift.id}`);
                    router.push("/login");
                    return;
                  }
                  const updated = await reserveGift(shop.id, gift.id);
                  setPending(updated);
                  setShop(await fetchShopList(token));
                }}
              >
                {"I'll get this"}
              </Button>
            ) : null}
            {"slots" in gift && !shop?.revealed
              ? gift.slots
                  .filter((slot) => slot.mine && slot.status !== "OPEN")
                  .map((slot) => (
                    <Row as="span" key={slot.index} >
                      {slot.status === "RESERVED" ? (
                        <Button variant="solid"
                          type="button"
                          
                          onClick={() => setPending(gift)}
                        >
                          Did you buy it?
                        </Button>
                      ) : (
                        <Button variant="quiet"
                          type="button"
                          
                          onClick={async () => {
                            if (!shop) return;
                            await setPurchased(
                              shop.id,
                              gift.id,
                              slot.index,
                              false,
                            );
                            setShop(await fetchShopList(token));
                          }}
                        >
                          Undo purchased
                        </Button>
                      )}
                      <Button variant="quiet"
                        type="button"
                        
                        onClick={async () => {
                          if (!shop) return;
                          await releaseGift(shop.id, gift.id, slot.index);
                          setShop(await fetchShopList(token));
                        }}
                      >
                        Release
                      </Button>
                    </Row>
                  ))
              : null}
            {"slots" in gift && shop
              ? gift.slots
                  .filter((slot) => slot.mine && slot.status !== "OPEN")
                  .map((slot) => (
                    <CreditControl
                      key={`${slot.index}:${slot.credit}:${slot.fromLabel}`}
                      slot={slot}
                      locked={shop.creditLocked}
                      onSave={async (choice) => {
                        await setGiftCredit(shop.id, gift.id, slot.index, choice.credit, choice.fromLabel);
                        setShop(await fetchShopList(token));
                      }}
                    />
                  ))
              : null}
          </Card>
        ))}
      </ul>
      {signedIn && shop && shop.canPoke && !shop.revealed && shopperThinBands.length > 0 ? (
        <ShopperPokeSection
          listId={shop.id}
          recipientName={shop.recipientName}
          bands={shopperThinBands}
          myPokes={shop.myPokes}
          onPoked={async () => setShop(await fetchShopList(token))}
         />
      ) : null}
      {pending ? (
        <BuyDialog
          gift={pending}
          note={note}
          setNote={setNote}
          onAnswer={async (bought, choice) => {
            const slot = myClaimSlot(pending);
            if (!slot || !shop) return;
            await setPurchased(shop.id, pending.id, slot.index, bought, note);
            if (creditChanged(slot, choice)) {
              await setGiftCredit(shop.id, pending.id, slot.index, choice.credit, choice.fromLabel);
            }
            setNote("");
            setPending(null);
            setShop(await fetchShopList(token));
          }}
          onNotYet={async (choice) => {
            const slot = myClaimSlot(pending);
            if (slot && shop && creditChanged(slot, choice)) {
              await setGiftCredit(shop.id, pending.id, slot.index, choice.credit, choice.fromLabel);
            }
            setPending(null);
            if (shop) setShop(await fetchShopList(token));
          }}
          onClose={async () => {
            setPending(null);
            if (shop) setShop(await fetchShopList(token));
          }}
         />
      ) : null}
    </>
  );
}

function ClaimLine({
  verb,
  name,
  avatarId,
  note,
}: {
  verb: string;
  name: string;
  avatarId?: string | null;
  note?: string | null;
}) {
  return (
    <span {...stylex.props(ui.row)}>
      <Avatar name={name} avatarId={avatarId} labelled={false} />
      <span>
        {verb} by {name}
        {note ? ` — ${note}` : ""}
      </span>
    </span>
  );
}

export default function ListPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <ListPageInner  />
    </Suspense>
  );
}
