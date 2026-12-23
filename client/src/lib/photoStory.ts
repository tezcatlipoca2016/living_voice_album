import { nextChapterSlot } from "./quickRecording";

export const PHOTO_STORY_QUESTIONS = [
  "Who is in this photo, and what were they like?",
  "Where and when was this taken?",
  "What was happening just before or after this moment?",
  "What makes this photo special to you?",
  "What would you like your family to remember about this day?",
];
export const PHOTO_STORY_PROMPT = "What is the story behind this photo?";
export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
export const PHOTO_FILE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const supportedTypes = new Set(PHOTO_FILE_ACCEPT.split(","));

export function validateStoryPhoto(file: Pick<File, "type" | "size">): void {
  if (!supportedTypes.has(file.type.toLowerCase())) {
    throw new Error(
      "Please choose a JPG, PNG, WebP, or GIF photo. For an iPhone HEIC photo, export it as JPG first."
    );
  }
  if (file.size === 0)
    throw new Error("This photo is empty. Please choose another one.");
  if (file.size > MAX_PHOTO_BYTES)
    throw new Error("Please choose a photo smaller than 12 MB.");
}

export interface PhotoUploadAttempt {
  projectId?: number;
  chapterId?: number;
}

/** One attempt belongs to one selected photo. Keep it for retry; never reuse another photo's chapter. */
export async function savePhotoStory<
  T extends { id: number; photoUrl: string | null },
>(
  file: File,
  attempt: PhotoUploadAttempt,
  services: {
    ensureProject: () => Promise<number>;
    listChapters: (projectId: number) => Promise<Array<{ slotNumber: number }>>;
    createChapter: (input: {
      projectId: number;
      promptText: string;
      slotNumber: number;
    }) => Promise<{ id: number } | undefined>;
    encode: (file: File) => Promise<string>;
    upload: (input: {
      chapterId: number;
      photoData: string;
      contentType: string;
    }) => Promise<T | undefined>;
  }
): Promise<T> {
  validateStoryPhoto(file);
  // Encode before creating an empty book/chapter if the file cannot be read.
  const photoData = await services.encode(file);
  if (!attempt.projectId) attempt.projectId = await services.ensureProject();
  if (!attempt.chapterId) {
    const chapters = await services.listChapters(attempt.projectId);
    const chapter = await services.createChapter({
      projectId: attempt.projectId,
      promptText: PHOTO_STORY_PROMPT,
      slotNumber: nextChapterSlot(chapters),
    });
    if (!chapter)
      throw new Error("Could not prepare your photo story. Please try again.");
    // Checkpoint identity BEFORE upload; a failure must not create another chapter on retry.
    attempt.chapterId = chapter.id;
  }
  const saved = await services.upload({
    chapterId: attempt.chapterId,
    photoData,
    contentType: file.type,
  });
  if (!saved || saved.id !== attempt.chapterId || !saved.photoUrl) {
    throw new Error(
      "Your photo has not been confirmed saved. Please try again."
    );
  }
  return saved;
}

export async function savePhotoStoryText<
  T extends { id: number; photoCaption: string | null },
>(
  chapterId: number,
  text: string,
  save: (input: {
    chapterId: number;
    photoCaption: string;
  }) => Promise<T | undefined>
): Promise<T> {
  if (text.length > 1500)
    throw new Error("Please keep this written story within 1,500 characters.");
  const result = await save({ chapterId, photoCaption: text });
  if (
    !result ||
    result.id !== chapterId ||
    (result.photoCaption ?? "") !== text
  ) {
    throw new Error(
      "Your written story has not been confirmed saved. Your words are still here; please try again."
    );
  }
  return result;
}

export function photoStoryQuestions(custom: string[] = []): string[] {
  return Array.from(
    new Set([
      ...PHOTO_STORY_QUESTIONS,
      ...custom.map(text => text.trim()).filter(Boolean),
    ])
  );
}
