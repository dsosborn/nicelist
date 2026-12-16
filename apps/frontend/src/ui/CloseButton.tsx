import { IconButton } from "@/ui/IconButton";

type CloseButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "children"
> & {
  "aria-label"?: string;
};

export function CloseButton({ "aria-label": label = "Close", ...props }: CloseButtonProps) {
  return (
    <IconButton aria-label={label} variant="quiet" {...props}>
      ×
    </IconButton>
  );
}
