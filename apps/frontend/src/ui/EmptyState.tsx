import type { ReactNode } from "react";
import { Card } from "@/ui/Card";
import { Heading } from "@/ui/Heading";
import { Text } from "@/ui/Text";

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <Card>
      <Heading level={2}>{title}</Heading>
      {children ? <Text>{children}</Text> : null}
    </Card>
  );
}
