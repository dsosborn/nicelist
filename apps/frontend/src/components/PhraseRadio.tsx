"use client";

import { RadioGroup } from "@/ui/RadioGroup";
import {
  membershipCopy,
  timingCopy,
  visibilityCopy,
  type MembershipPhrase,
  type TimingPhrase,
  type Visibility,
} from "@/lib/api";

export function VisibilityRadio({
  value,
  onChange,
}: {
  value: Visibility;
  onChange: (value: Visibility) => void;
}) {
  return (
    <RadioGroup
      label="Who can see this list"
      value={value}
      options={visibilityCopy}
      onChange={onChange}
      markSelected
    />
  );
}

export function TimingRadio({
  value,
  onChange,
}: {
  value: TimingPhrase;
  onChange: (value: TimingPhrase) => void;
}) {
  return (
    <RadioGroup
      label="When this experience happens"
      value={value}
      options={timingCopy}
      onChange={onChange}
      markSelected
    />
  );
}

export function MembershipRadio({
  value,
  onChange,
}: {
  value: MembershipPhrase;
  onChange: (value: MembershipPhrase) => void;
}) {
  return (
    <RadioGroup
      label="Membership type"
      value={value}
      options={membershipCopy}
      onChange={onChange}
      markSelected
    />
  );
}
