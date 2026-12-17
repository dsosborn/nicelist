import * as stylex from "@stylexjs/stylex";
import { isAmazonImageUrl, isAmazonUrl } from "@/lib/amazon";
import { AvatarMark } from "@/ui/avatars";
import { colors, radius } from "@/ui/tokens.stylex";

const styles = stylex.create({
  image: {
    width: "4.5rem",
    height: "4.5rem",
    objectFit: "cover",
    borderRadius: radius.control,
    backgroundColor: colors.background,
    flexShrink: 0,
  },
  placeholder: {
    width: "4.5rem",
    height: "4.5rem",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0.5rem",
    boxSizing: "border-box",
    borderRadius: radius.control,
    backgroundColor: colors.background,
  },
});

export function httpsImage(value: string | null | undefined) {
  if (!value || !value.startsWith("https://") || isAmazonImageUrl(value)) return null;
  return value;
}

// Amazon's terms don't allow copying its images, so an Amazon gift never shows a page image and
// gets a placeholder instead. Other gifts without an image render nothing.
export function GiftImage({
  url,
  image,
  imageUrl,
  title,
}: {
  url: string | null | undefined;
  image?: string | null;
  imageUrl?: string | null;
  title?: string | null;
}) {
  const amazon = isAmazonUrl(url);
  const source = amazon ? null : httpsImage(image) || httpsImage(imageUrl);
  if (source) {
    return (
      // Gift images are already on CloudFront. The static export does not optimize them.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={source} alt={title || ""} {...stylex.props(styles.image)} />
    );
  }
  if (!amazon) return null;
  return (
    <div data-testid="gift-placeholder" aria-hidden="true" {...stylex.props(styles.placeholder)}>
      <AvatarMark id="gift" />
    </div>
  );
}
