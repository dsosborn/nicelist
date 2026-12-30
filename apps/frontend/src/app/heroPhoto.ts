import tokens from "@/ui/tokens/nicelist.tokens.json";
import { withAlpha } from "@/ui/withAlpha";

const photoScrim = tokens.color.photoScrim.$value.hex;

export const heroPhotoImage =
  `linear-gradient(100deg, ${withAlpha(photoScrim, 0.42)} 0%, ${withAlpha(photoScrim, 0.12)} 46%, ${withAlpha(photoScrim, 0)} 68%), url(/hero-holiday.jpg)`;
