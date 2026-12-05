import { useCallback, useEffect, useRef, useState } from "react";
import {
  RecordingSession,
  type RecordingComplete,
  type RecordingSnapshot,
} from "@/lib/recordingSession";
import {
  appendRecordingDraftChunk,
  createRecordingDraft,
  deleteRecordingDraft,
  finalizeRecordingDraft,
  markRecordingDraftSaved,
  setRecordingDraftActive,
  type RecordingDraftContext,
} from "@/lib/recordingDraftStore";

export type { RecordingState } from "@/lib/recordingSession";
export type { RecordingDraftContext } from "@/lib/recordingDraftStore";

interface UseMediaRecorderOptions {
  mediaType: "audio" | "video";
  onRecordingComplete?: RecordingComplete;
  draftContext?: RecordingDraftContext;
}

export interface UseMediaRecorderReturn extends RecordingSnapshot {
  /** False on unsupported/denied/cancelled or duplicate starts; see error for details. */
  startRecording: () => Promise<boolean>;
  stopRecording: () => void;
  /** Reset capture/UI without deleting its on-device backup or completing an upload. */
  resetRecording: () => void;
  activeDraftId: string | null;
  draftStatus: "idle" | "saving" | "protected" | "unavailable";
  draftError: string | null;
  /** Call only after the server confirms the recording has been saved. */
  markDraftSaved: () => Promise<void>;
  /** Explicitly delete this capture's backup and reset the recorder. */
  discardDraft: () => Promise<void>;
}

interface DraftHandle {
  id: string;
  ownerId: number;
  token: number;
  unavailable: boolean;
  committed: boolean;
  removed: boolean;
}

function storageWarning(error: unknown): string {
  const detail =
    error instanceof Error
      ? error.message
      : "Device storage could not be accessed.";
  return `On-device backup unavailable. Keep this page open and save or download your recording before leaving. Check browser storage permissions or free device space, then try again. ${detail}`;
}

export function useMediaRecorder({
  mediaType,
  onRecordingComplete,
  draftContext,
}: UseMediaRecorderOptions): UseMediaRecorderReturn {
  const sessionRef = useRef<RecordingSession | null>(null);
  if (!sessionRef.current) sessionRef.current = new RecordingSession();
  const session = sessionRef.current;
  const [snapshot, setSnapshot] = useState(() => session.getSnapshot());
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] =
    useState<UseMediaRecorderReturn["draftStatus"]>("idle");
  const [draftError, setDraftError] = useState<string | null>(null);
  const optionsRef = useRef({ mediaType, onRecordingComplete, draftContext });
  optionsRef.current = { mediaType, onRecordingComplete, draftContext };
  const mounted = useRef(true);
  const tokenRef = useRef(0);
  const pendingStart = useRef<number | null>(null);
  const draftRef = useRef<DraftHandle | null>(null);
  const completingDrafts = useRef(new Set<DraftHandle>());

  const isCurrent = useCallback(
    (handle: DraftHandle) =>
      mounted.current &&
      draftRef.current === handle &&
      tokenRef.current === handle.token,
    []
  );

  const reportStorageError = useCallback(
    (handle: DraftHandle | null, error: unknown) => {
      if (handle) handle.unavailable = true;
      if (mounted.current && (!handle || isCurrent(handle))) {
        setDraftStatus("unavailable");
        setDraftError(storageWarning(error));
      }
    },
    [isCurrent]
  );

  useEffect(() => {
    mounted.current = true;
    session.setListener(next => {
      setSnapshot(next);
      if (next.state === "error") {
        const handle = draftRef.current;
        if (handle) setRecordingDraftActive(handle.id, false);
      }
    });
    return () => {
      mounted.current = false;
      ++tokenRef.current;
      pendingStart.current = null;
      const handle = draftRef.current;
      // Stop still delivers its final data event to the original journal, never to
      // React or the server callback. Already committed chunks are never deleted.
      session.dispose();
      if (handle) setRecordingDraftActive(handle.id, false);
    };
  }, [session]);

  // Capture ALL options at START, before awaiting journal creation or permissions.
  const startRecording = useCallback(async (): Promise<boolean> => {
    if (
      pendingStart.current !== null ||
      ["starting", "recording", "stopping"].includes(
        session.getSnapshot().state
      )
    )
      return false;
    const token = ++tokenRef.current;
    pendingStart.current = token;
    const options = optionsRef.current;
    const context = options.draftContext
      ? { ...options.draftContext, mediaType: options.mediaType }
      : undefined;
    draftRef.current = null;
    setActiveDraftId(null);
    setDraftStatus(context ? "saving" : "idle");
    setDraftError(null);
    let handle: DraftHandle | null = null;
    if (context) {
      try {
        const id = await createRecordingDraft(context);
        if (!mounted.current || token !== tokenRef.current) {
          // Only an empty preparation was cancelled; no recorded bytes exist yet.
          await deleteRecordingDraft(id, context.ownerId).catch(
            () => undefined
          );
          return false;
        }
        handle = {
          id,
          ownerId: context.ownerId,
          token,
          unavailable: false,
          committed: false,
          removed: false,
        };
        draftRef.current = handle;
        setActiveDraftId(id);
        setRecordingDraftActive(id, true);
      } catch (error) {
        if (!mounted.current || token !== tokenRef.current) return false;
        reportStorageError(null, error);
      }
    }
    if (!mounted.current || token !== tokenRef.current) return false;
    const captureDraft = handle;
    const started = await session.start(
      options.mediaType,
      async (blob, durationSeconds) => {
        if (captureDraft && !captureDraft.removed) {
          // RecordingSession has awaited every onChunk transaction before this point.
          try {
            // A missing chunk makes the recovered container potentially incomplete.
            // Keep its status `recording` (partial), never advertise it as ready.
            if (!captureDraft.unavailable) {
              await finalizeRecordingDraft(
                captureDraft.id,
                captureDraft.ownerId,
                { durationSeconds, mimeType: blob.type }
              );
              if (isCurrent(captureDraft)) setDraftStatus("protected");
            }
          } catch (error) {
            reportStorageError(captureDraft, error);
          }
          setRecordingDraftActive(captureDraft.id, false);
        }
        if (mounted.current && token === tokenRef.current) {
          if (captureDraft) completingDrafts.current.add(captureDraft);
          try {
            await options.onRecordingComplete?.(blob, durationSeconds);
          } finally {
            if (captureDraft) completingDrafts.current.delete(captureDraft);
          }
        }
      },
      captureDraft
        ? {
            onChunk: async ({ blob, sequence, durationSeconds }) => {
              if (captureDraft.removed) return;
              try {
                await appendRecordingDraftChunk(
                  captureDraft.id,
                  captureDraft.ownerId,
                  sequence,
                  blob,
                  durationSeconds
                );
                captureDraft.committed = true;
                if (isCurrent(captureDraft) && !captureDraft.unavailable)
                  setDraftStatus("protected");
              } catch (error) {
                reportStorageError(captureDraft, error);
              }
            },
            onInterrupted: () => {
              setRecordingDraftActive(captureDraft.id, false);
            },
          }
        : {}
    );
    if (pendingStart.current === token) pendingStart.current = null;
    if (!started && captureDraft) {
      setRecordingDraftActive(captureDraft.id, false);
      // Empty denied/cancelled preparations are safe to remove. Nonempty captures
      // are always retained unless the caller explicitly discards or confirms save.
      if (!captureDraft.committed) {
        try {
          await deleteRecordingDraft(captureDraft.id, captureDraft.ownerId);
          if (isCurrent(captureDraft)) {
            draftRef.current = null;
            setActiveDraftId(null);
            setDraftStatus("idle");
          }
        } catch (error) {
          reportStorageError(captureDraft, error);
        }
      }
    }
    return started;
  }, [isCurrent, reportStorageError, session]);

  const stopRecording = useCallback(() => {
    // A stop during async journal creation cancels the pending preparation too.
    if (
      pendingStart.current !== null &&
      session.getSnapshot().state !== "recording"
    ) {
      ++tokenRef.current;
      pendingStart.current = null;
      const handle = draftRef.current;
      if (handle) setRecordingDraftActive(handle.id, false);
      session.reset();
      draftRef.current = null;
      setActiveDraftId(null);
      setDraftStatus("idle");
      return;
    }
    session.stop();
  }, [session]);

  const resetRecording = useCallback(() => {
    ++tokenRef.current;
    pendingStart.current = null;
    const handle = draftRef.current;
    session.reset();
    if (handle) setRecordingDraftActive(handle.id, false);
    draftRef.current = null;
    setActiveDraftId(null);
    setDraftStatus("idle");
    setDraftError(null);
  }, [session]);

  const markDraftSaved = useCallback(async () => {
    // A caller may reset while its upload is awaiting the server, then start a new
    // capture. Its late confirmation must never clear the newer capture's bytes.
    // With overlapping old/new completions, refuse ambiguous cleanup (retaining
    // an extra backup is safer than deleting the wrong recording).
    if (completingDrafts.current.size > 1) {
      throw new Error(
        "Multiple recordings are finishing. Clear the saved backup from recovery after checking playback."
      );
    }
    const completing = Array.from(completingDrafts.current)[0];
    const handle = completing ?? draftRef.current;
    if (!handle || handle.removed) return;
    try {
      await markRecordingDraftSaved(handle.id, handle.ownerId);
      handle.removed = true;
      setRecordingDraftActive(handle.id, false);
      if (draftRef.current === handle && mounted.current) {
        draftRef.current = null;
        setActiveDraftId(null);
        setDraftStatus("idle");
        setDraftError(null);
      }
    } catch (error) {
      reportStorageError(handle, error);
      throw error;
    }
  }, [reportStorageError]);

  const discardDraft = useCallback(async () => {
    const handle = draftRef.current;
    // Invalidate pending creation/permission/completion even if there is no draft.
    resetRecording();
    if (!handle || handle.removed) return;
    handle.removed = true;
    try {
      await deleteRecordingDraft(handle.id, handle.ownerId);
    } catch (error) {
      // Keep the ID available for an explicit deletion retry; never claim deletion.
      handle.removed = false;
      if (mounted.current && !draftRef.current) {
        handle.token = tokenRef.current;
        draftRef.current = handle;
        setActiveDraftId(handle.id);
        reportStorageError(handle, error);
      }
      throw error;
    }
  }, [reportStorageError, resetRecording]);

  return {
    ...snapshot,
    startRecording,
    stopRecording,
    resetRecording,
    activeDraftId,
    draftStatus,
    draftError,
    markDraftSaved,
    discardDraft,
  };
}
