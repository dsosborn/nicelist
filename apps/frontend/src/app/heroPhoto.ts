import { colors } from "@/ui/tokens.stylex";
import { withAlpha } from "@/ui/withAlpha";

export const heroPhotoImage =
  `linear-gradient(100deg, ${withAlpha(colors.photoScrim, 0.42)} 0%, ${withAlpha(colors.photoScrim, 0.12)} 46%, ${withAlpha(colors.photoScrim, 0)} 68%), url(/hero-holiday.jpg)`;
