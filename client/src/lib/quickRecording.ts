export interface QuickRecordingDraft {
  projectId: number;
  promptText: string;
  keyword: string;
  blob: Blob;
  durationSeconds: number;
  chapterId?: number;
  saved?: boolean;
}

export function nextChapterSlot(
  chapters: Array<{ slotNumber: number }>
): number {
  return Math.max(0, ...chapters.map(chapter => chapter.slotNumber)) + 1;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(
        new Error(
          "Could not read your recording. Keep this page open and try again."
        )
      );
    reader.onabort = () =>
      reject(new Error("Reading the recording was interrupted."));
    reader.onload = () => {
      const encoded =
        typeof reader.result === "string"
          ? reader.result.split(",")[1]
          : undefined;
      if (!encoded)
        reject(new Error("Your recording is empty. Please record again."));
      else resolve(encoded);
    };
    reader.readAsDataURL(blob);
  });
}

interface QuickRecordingServices {
  listChapters: () => Promise<Array<{ slotNumber: number }>>;
  createChapter: (input: {
    projectId: number;
    promptText: string;
    slotNumber: number;
  }) => Promise<{ id: number } | undefined>;
  uploadRecording: (input: {
    chapterId: number;
    mediaData: string;
    mediaType: "audio";
    contentType: string;
    durationSeconds: number;
  }) => Promise<unknown>;
  encode?: (blob: Blob) => Promise<string>;
  onChapterReady?: (chapterId: number) => Promise<void>;
}

/** Mutates only the retry target/success marker; retains the original Blob on failure. */
export async function saveQuickRecording(
  draft: QuickRecordingDraft,
  services: QuickRecordingServices
): Promise<number> {
  if (draft.saved && draft.chapterId) return draft.chapterId;
  if (!draft.blob.size)
    throw new Error("Your recording is empty. Please record again.");
  const mediaData = await (services.encode ?? blobToBase64)(draft.blob);
  if (!draft.chapterId) {
    const chapters = await services.listChapters();
    const chapter = await services.createChapter({
      projectId: draft.projectId,
      promptText: draft.promptText,
      slotNumber: nextChapterSlot(chapters),
    });
    if (!chapter)
      throw new Error("Could not create a story entry. Please try again.");
    draft.chapterId = chapter.id;
  }
  await services.onChapterReady?.(draft.chapterId);
  await services.uploadRecording({
    chapterId: draft.chapterId,
    mediaData,
    mediaType: "audio",
    contentType: draft.blob.type || "audio/webm",
    durationSeconds: Math.max(1, Math.round(draft.durationSeconds)),
  });
  draft.saved = true;
  return draft.chapterId;
}
