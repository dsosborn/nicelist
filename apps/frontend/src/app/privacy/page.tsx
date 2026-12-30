import Link from "next/link";
import * as stylex from "@stylexjs/stylex";
import { AppHeader } from "@/components/AppHeader";
import { Container } from "@/ui/Container";
import { Heading } from "@/ui/Heading";
import { ui } from "@/ui/styles";

export default function PrivacyPage() {
  return (
    <>
      <AppHeader />
      <Container as="main">
        <p {...stylex.props(ui.kicker)}>Nicelist</p>
        <Heading>Privacy</Heading>
        <div {...stylex.props(ui.prose)}>
          <p>
            Nicelist stores the email you use to sign up, and your name from
            Google when you sign in that way. You can change the name other people
            see, and you choose an illustration. Nicelist stores that choice, not a photo.
          </p>
          <p>
            A public list can be opened by anyone with the link, including someone
            who is signed out. That view shows gifts and whether each one is open,
            reserved, or purchased. It does not show shopper names.
          </p>
          <p>
            A child is a name on an adult&apos;s account. Nicelist does not
            collect a child&apos;s email, password, or birthdate.
          </p>
          <p>
            Claim details stay hidden from the person the list is for until they
            choose to reveal it. After reveal they see which gifts were purchased,
            reserved but never marked bought, or still open, without names. To write thank-you notes they can then choose to see
            who gave what. Once they do, each giver is named by display name or
            by a &quot;from&quot; line the giver chose, but only for current
            friends and the adults who manage the list. Anyone else shows as a
            friend. Until the owner opens that list, a giver can switch their
            name off when they mark a gift bought, or later, and then their gift
            appears with no name. After the owner opens it, that choice is
            locked. A gift that was only reserved is never named. People who
            chip in toward a gift are named on that list in the same way, with
            the amount.
          </p>
          <p>
            Pasting a product link asks Nicelist to fetch that exact page for a
            title, a price, and an image. The image is stored by Nicelist. If the
            fetch fails, the link you pasted is kept. For an Amazon link,
            Nicelist reads only the title. It does not fetch or store an
            Amazon image or price. The gift shows a placeholder picture and
            sends shoppers to Amazon for the price, with a budget tier if the
            person who made the list picked one. A public link preview can
            show the list name and up to two gift titles. A friends-only or
            private list, and a link that does not match a list, shows only the
            name Nicelist.
          </p>
          <p>
            Nicelist emails a friend request, a poke to the adults who manage a
            list, and a daily note of how many gifts are still open. When a gift
            is reserved or purchased, friends who can already see that list are
            told the gift was taken or purchased. That mail does not name the
            buyer, and it is not sent to the person the list is for.
          </p>
          <p>
            A custom gift can have a goal. Shoppers see progress. The owner sees
            the goal they set, and does not see the contributed total or who paid
            until they reveal the list. A past season is kept and cannot be edited.
          </p>
          <p>
            A shopping list is private to the shopper. The recipient&apos;s
            account cannot read it.
          </p>
          <p>
            When you ask for gift ideas, Nicelist sends the gift titles, notes,
            and prices you can already see, and the price band, to generate a few
            ideas. A friend who can see a list can poke the editors to add more
            gifts in a price band, and the people who edit that list see that
            friend&apos;s display name and the band. A rating you give a gift you
            received is anonymous to other people, including the giver. The trial
            does not collect age or gender.
          </p>
          <p>
            A browser agent can use a signed-in Nicelist tab to take the same
            actions you can take. It cannot see claim details you cannot see.
          </p>
          <p>
            Nicelist uses Google Tag Manager and Google Analytics to measure how
            the site is used. Those events name the action and do not include the
            contents of a list, gift titles, notes, prices, email addresses,
            display names, the share token, the list id, or who claimed a gift.
          </p>
          <p>
            The Nicelist Chrome extension, signed in with the same account, can
            read the product page you are viewing when you click it and send the
            title, the full URL, the price, the product image, and the selected
            size, color, or variant to Nicelist. Nicelist stores a copy of the
            image. On an Amazon page the extension reads only the full URL,
            and never the title, price, image, or variant.
            The extension shows the owner view only, so it
            cannot reveal who reserved or bought a gift.
          </p>
          <p>
            <Link href="/" {...stylex.props(ui.nav)}>
              Back home
            </Link>
          </p>
        </div>
      </Container>
    </>
  );
}
