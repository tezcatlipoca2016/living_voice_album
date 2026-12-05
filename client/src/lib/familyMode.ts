import { nextChapterSlot } from "./quickRecording";

export const FAMILY_QUESTIONS = [
  "Tell us about a memory you would like your family to always remember.",
  "What was your childhood home like?",
  "Who made you feel loved when you were growing up?",
  "What family tradition would you like us to keep?",
];

export type FamilyAction = "story" | "photo" | "read";
type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;
const preferenceKey = (ownerId: number) =>
  `living-voice-family-mode:${ownerId}`;

/** Only a display preference goes into localStorage. Never store recordings here. */
export function readFamilyModePreference(
  ownerId: number,
  storage?: PreferenceStorage
): boolean {
  try {
    const value = (storage ?? window.localStorage).getItem(
      preferenceKey(ownerId)
    );
    return value !== "advanced";
  } catch {
    return true;
  }
}

export function saveFamilyModePreference(
  ownerId: number,
  familyMode: boolean,
  storage?: PreferenceStorage
): boolean {
  try {
    (storage ?? window.localStorage).setItem(
      preferenceKey(ownerId),
      familyMode ? "family" : "advanced"
    );
    return true;
  } catch {
    // A blocked preference store must never prevent using either experience.
    return false;
  }
}

export interface FamilyChapter {
  id: number;
  slotNumber: number;
  promptText: string;
  mediaUrl: string | null;
  photoUrl: string | null;
  transcript: string | null;
}

const normalizedPrompt = (prompt: string) => prompt.trim().toLocaleLowerCase();

/** Reuse only an appropriate unfinished entry; never overwrite a recorded story. */
export async function prepareFamilyChapter<T extends FamilyChapter>(
  input: { projectId: number; promptText: string; action: "story" | "photo" },
  services: {
    listChapters: () => Promise<T[]>;
    createChapter: (input: {
      projectId: number;
      promptText: string;
      slotNumber: number;
    }) => Promise<T | undefined>;
  }
): Promise<{ chapter: T; chapters: T[]; created: boolean }> {
  const promptText = input.promptText.trim();
  if (!promptText) throw new Error("Please choose or write a question first.");
  const chapters = await services.listChapters();
  const reusable = chapters.find(
    chapter =>
      normalizedPrompt(chapter.promptText) === normalizedPrompt(promptText) &&
      (input.action === "photo"
        ? !chapter.photoUrl
        : !chapter.mediaUrl && !chapter.transcript)
  );
  if (reusable) return { chapter: reusable, chapters, created: false };
  const chapter = await services.createChapter({
    projectId: input.projectId,
    promptText,
    slotNumber: nextChapterSlot(chapters),
  });
  if (!chapter)
    throw new Error("The story entry could not be created. Please try again.");
  return { chapter, chapters: [...chapters, chapter], created: true };
}

export function familyRecordingStage(input: {
  starting: boolean;
  recording: boolean;
  stopping: boolean;
  uploading: boolean;
  pending: boolean;
  saved: boolean;
}): { label: string; description: string } {
  if (input.starting)
    return {
      label: "Opening your microphone",
      description: "Allow microphone access when your browser asks.",
    };
  if (input.recording)
    return {
      label: "Recording your voice",
      description: "Take your time. Press to Stop when you are finished.",
    };
  if (input.stopping)
    return {
      label: "Recorded — finishing on this device",
      description:
        "Please keep this page open while we prepare your recording.",
    };
  if (input.uploading)
    return {
      label: "Recorded on this device — uploading",
      description: "Not saved to your book yet. Please keep this page open.",
    };
  if (input.pending)
    return {
      label: "Recorded on this device — not uploaded",
      description:
        "Your recording is still here. Retry saving or download a backup below.",
    };
  if (input.saved)
    return {
      label: "Saved to your book",
      description:
        "Your recording is safely uploaded. You can listen below or return to your family choices.",
    };
  return {
    label: "Ready when you are",
    description: "Nothing records until you press the start button.",
  };
}

/** Optional transcript/QR failures do not invalidate confirmed media persistence. */
export async function confirmFamilyRecordingSaved(
  result: { recordingSaved?: boolean },
  markDraftSaved: () => Promise<void>
): Promise<void> {
  if (result.recordingSaved !== true) {
    throw new Error(
      "The server has not confirmed your recording was saved. Your local recording is kept for retry."
    );
  }
  await markDraftSaved();
}
