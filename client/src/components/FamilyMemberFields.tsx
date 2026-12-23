import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  validateFamilyMember,
  validateFamilySponsors,
  type FamilyMemberError,
  type FamilyMemberField,
} from "@shared/familySupport";

export type FamilyMemberDraft = {
  firstName: string;
  lastName: string;
  secondLastName: string;
  age: string;
  email: string;
};

export function emptyFamilyDraft(): FamilyMemberDraft {
  return { firstName: "", lastName: "", secondLastName: "", age: "", email: "" };
}

export function draftToInput(draft: FamilyMemberDraft) {
  return {
    firstName: draft.firstName,
    lastName: draft.lastName,
    secondLastName: draft.secondLastName,
    age: draft.age,
    email: draft.email,
  };
}

export type DraftValidation =
  | { ok: true }
  | { ok: false; index: number; error: FamilyMemberError };

/** Mirrors the server rules so families see problems before anything is sent. */
export function validateSponsorDrafts(
  accountEmail: string,
  drafts: FamilyMemberDraft[]
): DraftValidation {
  const result = validateFamilySponsors(
    accountEmail,
    drafts.map(draftToInput)
  );
  return result.ok ? { ok: true } : { ok: false, index: result.index, error: result.error };
}

export function validateOwnerDraft(accountEmail: string, draft: FamilyMemberDraft) {
  return validateFamilyMember({ ...draftToInput(draft), email: accountEmail });
}

type FamilyMemberFieldsProps = {
  idPrefix: string;
  value: FamilyMemberDraft;
  onChange: (next: FamilyMemberDraft) => void;
  error?: { field: FamilyMemberField | "sponsors"; message: string } | null;
  disabled?: boolean;
  ageOptional?: boolean;
  hideEmail?: boolean;
};

/**
 * First name, last name, second last name, age and email. Used for the account
 * holder and for each of the three family members who share the subscription.
 */
export function FamilyMemberFields({
  idPrefix,
  value,
  onChange,
  error,
  disabled,
  ageOptional,
  hideEmail,
}: FamilyMemberFieldsProps) {
  const set = (field: keyof FamilyMemberDraft) => (event: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...value, [field]: event.target.value });
  const invalid = (field: FamilyMemberField) =>
    error?.field === field ? true : undefined;
  const describedBy = (field: FamilyMemberField) =>
    error?.field === field ? `${idPrefix}-${field}-error` : undefined;
  const fieldError = (field: FamilyMemberField) =>
    error?.field === field ? (
      <p id={`${idPrefix}-${field}-error`} className="mt-1 text-xs text-destructive">
        {error.message}
      </p>
    ) : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`${idPrefix}-firstName`}>First name</Label>
        <Input
          id={`${idPrefix}-firstName`}
          name={`${idPrefix}-firstName`}
          value={value.firstName}
          onChange={set("firstName")}
          autoComplete="off"
          autoCapitalize="words"
          required
          maxLength={80}
          disabled={disabled}
          readOnly={disabled}
          aria-invalid={invalid("firstName")}
          aria-describedby={describedBy("firstName")}
          className="h-11 rounded-xl mt-1"
        />
        {fieldError("firstName")}
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-age`}>Age</Label>
        <Input
          id={`${idPrefix}-age`}
          name={`${idPrefix}-age`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={value.age}
          onChange={set("age")}
          autoComplete="off"
          placeholder={ageOptional ? "" : "e.g. 42"}
          required={!ageOptional}
          maxLength={3}
          disabled={disabled}
          readOnly={disabled}
          aria-invalid={invalid("age")}
          aria-describedby={describedBy("age")}
          className="h-11 rounded-xl mt-1"
        />
        {fieldError("age")}
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-lastName`}>Last name (father's family)</Label>
        <Input
          id={`${idPrefix}-lastName`}
          name={`${idPrefix}-lastName`}
          value={value.lastName}
          onChange={set("lastName")}
          autoComplete="off"
          autoCapitalize="words"
          required
          maxLength={80}
          disabled={disabled}
          readOnly={disabled}
          aria-invalid={invalid("lastName")}
          aria-describedby={describedBy("lastName")}
          className="h-11 rounded-xl mt-1"
        />
        {fieldError("lastName")}
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-secondLastName`}>
          Second last name (mother's family)
        </Label>
        <Input
          id={`${idPrefix}-secondLastName`}
          name={`${idPrefix}-secondLastName`}
          value={value.secondLastName}
          onChange={set("secondLastName")}
          autoComplete="off"
          autoCapitalize="words"
          maxLength={80}
          disabled={disabled}
          readOnly={disabled}
          aria-invalid={invalid("secondLastName")}
          aria-describedby={describedBy("secondLastName")}
          className="h-11 rounded-xl mt-1"
        />
        {fieldError("secondLastName")}
      </div>
      {!hideEmail && (
      <div className="sm:col-span-2">
        <Label htmlFor={`${idPrefix}-email`}>Email address</Label>
        <Input
          id={`${idPrefix}-email`}
          name={`${idPrefix}-email`}
          type="email"
          inputMode="email"
          value={value.email}
          onChange={set("email")}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          maxLength={320}
          disabled={disabled}
          readOnly={disabled}
          aria-invalid={invalid("email")}
          aria-describedby={describedBy("email")}
          className="h-11 rounded-xl mt-1"
        />
        {fieldError("email")}
      </div>
      )}
    </div>
  );
}
