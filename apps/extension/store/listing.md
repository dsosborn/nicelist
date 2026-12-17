# Nicelist — Chrome Web Store Listing

## Short description

Add the product you are viewing to your Nicelist wishlist without spoiling surprises.

## Detailed description

Nicelist is a place to keep a Christmas wishlist and share one link with family and friends without learning who bought what.

When you click the Nicelist extension button on a product page:

- It reads only the active tab you opened it on (`activeTab`).
- It reads the product title, the full page address in your address bar (including variant parameters), the price on the page, the product image address, and the selected size, color, or variant when one is chosen on the page. On Amazon pages it reads only the title, the address and the selected variant. It does not read Amazon prices or images.
- It puts the selected size, color, or variant into the gift note so you can edit it before saving. If it cannot tell which option is selected, it leaves the note blank.
- On other shops it sends the product image address with the gift. Nicelist stores its own copy. If that copy fails, the gift is still saved. Images and prices from Amazon are never copied. If you add an Amazon price yourself, it is shown as a price you set.
- It never substitutes a canonical or parent-product URL, and it never adds an affiliate or partner tag when you save a gift.
- It signs in with the same Nicelist account as `https://nicelist.co` (email/password or Google) and shows the owner view only, so it cannot reveal who reserved or purchased a gift on your wishlist.

## Permissions justification

- `activeTab` and `scripting`: Read the product title, exact URL, price (not on Amazon), and selected variant from the page you are currently viewing only when you click the extension action.
- `storage`: Keep your signed-in Nicelist session inside the extension.
- `identity`: Complete Google sign-in with your Nicelist account via `chrome.identity.launchWebAuthFlow`.
- Host permissions (`*.amazonaws.com`, `*.amazoncognito.com`): Authenticate with Amazon Cognito and call the Nicelist AppSync GraphQL API.
