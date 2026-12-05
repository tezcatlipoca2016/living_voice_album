import { nextChapterSlot } from "./quickRecording";
import {
  uploadCapturedRecording,
  type PendingRecording,
} from "./recordingUpload";
import type { RecordingDraft } from "./recordingDraftStore";

export interface RecoveryChapter {
  id: number;
  slotNumber: number;
  mediaUrl: string | null;
}

interface RecoveryServices {
  getDraft: (
    id: string,
    ownerId: number
  ) => Promise<RecordingDraft | undefined | null>;
  listChapters: (projectId: number) => Promise<RecoveryChapter[]>;
  createChapter: (input: {
    projectId: number;
    promptText: string;
    slotNumber: number;
  }) => Promise<{ id: number } | undefined>;
  updateContext: (
    id: string,
    ownerId: number,
    patch: { chapterId: number }
  ) => Promise<unknown>;
  upload: (
    recording: PendingRecording
  ) => Promise<{ recordingSaved?: boolean; id?: number }>;
  markSaved: (id: string, ownerId: number) => Promise<unknown>;
  confirmReplace?: (chapter: RecoveryChapter) => boolean | Promise<boolean>;
}

export interface RecoveryResult {
  chapterId: number;
  cleanupWarning: string | null;
}

const activeSaves = new Map<string, Promise<RecoveryResult>>();

/** The recovered recording always targets its original project/chapter. */
export function recoverRecordingDraft(
  draftId: string,
  ownerId: number,
  services: RecoveryServices
): Promise<RecoveryResult> {
  const key = `${ownerId}:${draftId}`;
  const existing = activeSaves.get(key);
  if (existing) return existing;
  const task = (async () => {
    const draft = await services.getDraft(draftId, ownerId);
    if (!draft || draft.context.ownerId !== ownerId)
      throw new Error(
        "This recording draft is not available for this account."
      );
    if (draft.status === "saved")
      throw new Error("This recording was already saved to your book.");
    if (!draft.blob.size)
      throw new Error(
        "This draft contains no audio or video. There is nothing to upload."
      );
    const chapters = await services.listChapters(draft.context.projectId);
    let chapterId = draft.context.chapterId;
    if (chapterId) {
      const chapter = chapters.find(chapter => chapter.id === chapterId);
      if (!chapter)
        throw new Error(
          "The original story entry is no longer in this book. Download the recording before discarding this draft."
        );
      if (chapter.mediaUrl && !(await services.confirmReplace?.(chapter)))
        throw new Error(
          "Replacement cancelled. Your draft and the saved story have both been kept."
        );
    } else {
      const chapter = await services.createChapter({
        projectId: draft.context.projectId,
        promptText: draft.context.promptText,
        slotNumber: nextChapterSlot(chapters),
      });
      if (!chapter)
        throw new Error(
          "Could not create a story entry. Your local recording has been kept."
        );
      chapterId = chapter.id;
      draft.context.chapterId = chapterId;
      // Persist identity before upload so a reload or failed upload cannot create a second recorded entry.
      await services.updateContext(draftId, ownerId, { chapterId });
    }
    const result = await services.upload({
      chapterId,
      blob: draft.blob,
      mediaType: draft.context.mediaType,
      durationSeconds: draft.durationSeconds,
    });
    if (result.recordingSaved !== true)
      throw new Error(
        "The server did not confirm saving this recording. Your draft has been kept."
      );
    let cleanupWarning: string | null = null;
    try {
      await services.markSaved(draftId, ownerId);
    } catch {
      cleanupWarning =
        "Your story is saved to the book, but this device could not remove its local backup. You can discard that backup after checking playback.";
    }
    return { chapterId, cleanupWarning };
  })();
  activeSaves.set(key, task);
  void task.finally(() => activeSaves.delete(key)).catch(() => undefined);
  return task;
}

export async function uploadRecoveredRecording(
  recording: PendingRecording,
  upload: Parameters<typeof uploadCapturedRecording>[1]
) {
  return uploadCapturedRecording(recording, upload);
}
