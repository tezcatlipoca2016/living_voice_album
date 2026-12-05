import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  HardDrive,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import {
  RECORDING_DRAFTS_CHANGED,
  deleteRecordingDraft,
  getActiveRecordingDraftIds,
  getRecordingDraft,
  listRecordingDrafts,
  markRecordingDraftSaved,
  updateRecordingDraftContext,
  type RecordingDraft,
} from "@/lib/recordingDraftStore";
import { recoverRecordingDraft } from "@/lib/recordingRecovery";
import {
  recordingFileExtension,
  uploadCapturedRecording,
} from "@/lib/recordingUpload";

interface RecordingRecoveryPanelProps {
  ownerId: number;
  projectId?: number;
  disabled?: boolean;
  onSaved?: () => void;
  onBusyChange?: (busy: boolean) => void;
}

function DraftPreview({
  draft,
  disabled,
  saving,
  onSave,
  onDiscard,
}: {
  draft: RecordingDraft;
  disabled: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(draft.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [draft.blob]);
  const interrupted = draft.status === "recording";
  return (
    <article className="rounded-xl bg-background text-foreground p-4 sm:p-5 space-y-3 border border-border">
      <div className="flex flex-wrap justify-between gap-2">
        <h4 className="font-medium text-base break-words">
          {draft.context.promptText || "Your unfinished story"}
        </h4>
        <span className="text-xs text-muted-foreground">
          {new Date(draft.updatedAt).toLocaleString()}
        </span>
      </div>
      <p className="text-sm font-medium">
        {interrupted
          ? "Interrupted recording — last available parts"
          : "Recorded · Saved on this device"}
      </p>
      <p className="text-sm text-muted-foreground">
        Not yet saved to your book.{" "}
        {Math.max(1, Math.round(draft.durationSeconds))} seconds available.
      </p>
      {interrupted && (
        <p className="text-sm text-amber-800 dark:text-amber-200">
          Listen before saving. The last moments may be missing, and some
          browsers cannot play an interrupted video or recording.
        </p>
      )}
      {url &&
        (draft.context.mediaType === "video" ? (
          <video
            aria-label="Recovered video recording"
            src={url}
            controls
            preload="metadata"
            className="w-full max-h-64 rounded-lg"
          />
        ) : (
          <audio
            aria-label="Recovered voice recording"
            src={url}
            controls
            preload="metadata"
            className="w-full"
          />
        ))}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={disabled || saving}
          onClick={onSave}
          className="min-h-11"
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? "Uploading to your book…" : "Save to Your Book"}
        </Button>
        <Button variant="outline" asChild disabled={!url} className="min-h-11">
          <a
            href={url}
            download={`recovered-story-${draft.id}.${recordingFileExtension(draft.blob.type)}`}
          >
            <Download className="mr-2 h-4 w-4" />
            Download Backup
          </a>
        </Button>
        <Button
          variant="ghost"
          disabled={disabled || saving}
          onClick={onDiscard}
          className="min-h-11"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Discard Local Draft
        </Button>
      </div>
    </article>
  );
}

export function RecordingRecoveryPanel({
  ownerId,
  projectId,
  disabled = false,
  onSaved,
  onBusyChange,
}: RecordingRecoveryPanelProps) {
  const utils = trpc.useUtils();
  const createChapter = trpc.chapters.create.useMutation();
  const uploadRecording = trpc.chapters.uploadRecording.useMutation();
  const [drafts, setDrafts] = useState<RecordingDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const actionRef = useRef(false);
  const generation = useRef(0);
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      const localDrafts = await listRecordingDrafts(ownerId, projectId);
      if (request !== generation.current) return;
      const activeIds = getActiveRecordingDraftIds();
      setDrafts(localDrafts.filter(draft => !activeIds.has(draft.id)));
      setError("");
    } catch (err) {
      if (request !== generation.current) return;
      setDrafts([]);
      setError(
        err instanceof Error
          ? err.message
          : "Could not read local recording backups."
      );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [ownerId, projectId]);

  useEffect(() => {
    setLoading(true);
    void refresh();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      if (timeout) clearTimeout(timeout);
      timeout = setTimeout(() => void refresh(), 200);
    };
    window.addEventListener(RECORDING_DRAFTS_CHANGED, changed);
    window.addEventListener("focus", changed);
    return () => {
      ++generation.current;
      if (timeout) clearTimeout(timeout);
      window.removeEventListener(RECORDING_DRAFTS_CHANGED, changed);
      window.removeEventListener("focus", changed);
    };
  }, [refresh]);

  useEffect(() => {
    if (!savingId) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [savingId]);
  useEffect(
    () => () => {
      if (actionRef.current) busyCallback.current?.(false);
    },
    []
  );

  const save = async (draft: RecordingDraft) => {
    if (disabled || actionRef.current) return;
    actionRef.current = true;
    setSavingId(draft.id);
    busyCallback.current?.(true);
    setError("");
    try {
      let processingWarning = false;
      const result = await recoverRecordingDraft(draft.id, ownerId, {
        getDraft: getRecordingDraft,
        listChapters: targetProjectId =>
          utils.chapters.list.fetch({ projectId: targetProjectId }),
        createChapter: input => createChapter.mutateAsync(input),
        updateContext: updateRecordingDraftContext,
        upload: async recording => {
          const saved = await uploadCapturedRecording(recording, input =>
            uploadRecording.mutateAsync(input)
          );
          processingWarning =
            saved.transcriptionStatus === "failed" ||
            saved.qrCodeStatus === "failed";
          return saved;
        },
        markSaved: markRecordingDraftSaved,
        confirmReplace: () =>
          window.confirm(
            "This entry already has a saved recording. Replace it with this recovered recording? Choose Cancel to keep both unchanged, then download your local backup."
          ),
      });
      toast.success("Your recovered story is saved to your book.");
      if (result.cleanupWarning) toast.warning(result.cleanupWarning);
      if (processingWarning)
        toast.info(
          "The recording is saved. Transcript or QR processing needs a retry in the recording dashboard."
        );
      void utils.chapters.list.invalidate({
        projectId: draft.context.projectId,
      });
      void utils.wordCloud.get.invalidate({
        projectId: draft.context.projectId,
      });
      void utils.auth.trialStatus.invalidate();
      onSaved?.();
      await refresh();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not save this story. Your local backup has been kept.";
      setError(message);
      toast.error(message);
    } finally {
      actionRef.current = false;
      setSavingId(null);
      busyCallback.current?.(false);
    }
  };
  const discard = async (draft: RecordingDraft) => {
    if (
      disabled ||
      actionRef.current ||
      !window.confirm(
        "Delete this device’s backup of this recording? Download it first if you want to keep it. This does not delete any story already saved to your book."
      )
    )
      return;
    actionRef.current = true;
    try {
      await deleteRecordingDraft(draft.id, ownerId);
      await refresh();
      toast.success("Local recording draft discarded.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not discard this local draft. Try again."
      );
    } finally {
      actionRef.current = false;
    }
  };
  // Never briefly render a previous account’s recordings while a scoped read is in flight.
  const visibleDrafts = drafts.filter(
    draft =>
      draft.context.ownerId === ownerId &&
      (projectId === undefined || draft.context.projectId === projectId)
  );
  if (loading && !visibleDrafts.length)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking this device for unfinished recordings…
      </p>
    );
  if (!visibleDrafts.length && !error) return null;
  return (
    <Card className="p-4 sm:p-6 bg-secondary/25 text-foreground space-y-4">
      <div>
        <h3 className="font-display text-xl font-semibold flex items-center gap-2">
          <HardDrive className="h-5 w-5 text-primary" />
          Recordings on This Device
        </h3>
        <p className="text-sm text-muted-foreground mt-2">
          Local backups belong to this account on this browser. Save them to
          your book for safekeeping. Clearing browser data or using a shared
          device can put them at risk; these are not permanent or offsite
          backups.
        </p>
      </div>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 p-3 space-y-2 text-sm"
        >
          <p className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            {error}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={Boolean(savingId)}
            onClick={() => void refresh()}
          >
            Check Local Drafts Again
          </Button>
        </div>
      )}
      {visibleDrafts.map(draft => (
        <DraftPreview
          key={draft.id}
          draft={draft}
          disabled={disabled || Boolean(savingId)}
          saving={savingId === draft.id}
          onSave={() => void save(draft)}
          onDiscard={() => void discard(draft)}
        />
      ))}
    </Card>
  );
}
