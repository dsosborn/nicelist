"use client";

import { useState } from "react";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Row } from "@/ui/Row";

export function PasswordInput({
  reveal = false,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { reveal?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <Row>
      <Input {...props} type={reveal && shown ? "text" : "password"} />
      {reveal ? (
        <Button variant="quiet" onClick={() => setShown((value) => !value)}>
          {shown ? "Hide password" : "Show password"}
        </Button>
      ) : null}
    </Row>
  );
}
