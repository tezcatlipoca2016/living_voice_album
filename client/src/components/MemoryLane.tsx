import { useState, useEffect, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Cloud,
  PenLine,
  Trash2,
  Loader2,
  Sparkles,
  Clock,
  Brain,
  Mic,
  Square,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useAuth } from "@/_core/hooks/useAuth";
import { updateRecordingDraftContext } from "@/lib/recordingDraftStore";
import { RecordingRecoveryPanel } from "@/components/RecordingRecoveryPanel";
import {
  saveQuickRecording,
  type QuickRecordingDraft,
} from "@/lib/quickRecording";

interface MemoryLaneProps {
  projectId: number;
  onBusyChange?: (busy: boolean) => void;
}

function memoryKeywords(value: string | null) {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    return Array.isArray(parsed)
      ? parsed
          .filter((item): item is string => typeof item === "string")
          .slice(0, 4)
      : [];
  } catch {
    return [];
  }
}

export function MemoryLane({ projectId, onBusyChange }: MemoryLaneProps) {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const [recovering, setRecovering] = useState(false);
  const recorderRef = useRef<ReturnType<typeof useMediaRecorder> | null>(null);
  const [memoryText, setMemoryText] = useState("");
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [showRecordDialog, setShowRecordDialog] = useState(false);
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = useState("");
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [playbackUrl, setPlaybackUrl] = useState("");
  const captureContext = useRef<{
    promptText: string;
    keyword: string;
    projectId: number;
  } | null>(null);
  const draftRef = useRef<QuickRecordingDraft | null>(null);
  const savingRef = useRef(false);
  const wordCloudQuery = trpc.wordCloud.get.useQuery({ projectId });
  const memoriesQuery = trpc.memories.list.useQuery({ projectId });
  const chaptersQuery = trpc.chapters.list.useQuery({ projectId });
  const createChapter = trpc.chapters.create.useMutation();
  const uploadRecording = trpc.chapters.uploadRecording.useMutation();

  const refreshSavedData = () => {
    void utils.chapters.list.invalidate({ projectId });
    void utils.wordCloud.get.invalidate({ projectId });
    void utils.memories.list.invalidate({ projectId });
    void utils.auth.trialStatus.invalidate();
  };
  const createMemory = trpc.memories.create.useMutation({
    onSuccess: () => {
      toast.success("Memory saved to your book.");
      setMemoryText("");
      refreshSavedData();
    },
    onError: err =>
      toast.error("Memory not saved. Your text is still here: " + err.message),
  });
  const deleteMemory = trpc.memories.delete.useMutation({
    onSuccess: () => {
      toast.success("Memory removed");
      refreshSavedData();
    },
    onError: err => toast.error("Could not remove memory: " + err.message),
  });
  const generateSubjects = trpc.mindMap.generateFromMemory.useMutation({
    onSuccess: data => {
      toast.success(`Generated ${data.nodes.length} mind map subjects.`);
      void utils.mindMap.list.invalidate({ projectId });
      void utils.wordCloud.get.invalidate({ projectId });
    },
    onError: err => toast.error("Could not generate subjects: " + err.message),
  });
  const generatePrompt = trpc.wordCloud.generatePrompt.useMutation();

  const saveDraft = async (draft: QuickRecordingDraft) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaveStatus("saving");
    setSaveError("");
    try {
      await saveQuickRecording(draft, {
        listChapters: () =>
          utils.chapters.list.fetch({ projectId: draft.projectId }),
        createChapter: input => createChapter.mutateAsync(input),
        onChapterReady: async chapterId => {
          const localId = recorderRef.current?.activeDraftId;
          if (!localId || !user) return;
          await updateRecordingDraftContext(localId, user.id, { chapterId });
        },
        uploadRecording: async input => {
          const result = await uploadRecording.mutateAsync(input);
          if (result.recordingSaved !== true)
            throw new Error(
              "The server did not confirm saving your recording."
            );
          if (
            result.qrCodeStatus === "failed" ||
            result.transcriptionStatus === "failed"
          )
            toast.info(
              "Your recording is saved. QR or transcript processing can be retried in the recording dashboard."
            );
          return result;
        },
      });
      try {
        await recorderRef.current?.markDraftSaved();
      } catch {
        toast.warning(
          "Your story is saved, but this device could not remove its backup. You may discard it after checking playback."
        );
      }
      setSaveStatus("saved");
      toast.success("Your voice story is saved to your book.");
      refreshSavedData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "The connection failed.";
      setSaveStatus("error");
      setSaveError(message);
      toast.error(
        "Recording not saved yet. Retry or download your audio before leaving."
      );
    } finally {
      savingRef.current = false;
    }
  };

  const recorder = useMediaRecorder({
    mediaType: "audio",
    draftContext: user
      ? {
          ownerId: user.id,
          projectId,
          promptText: generatedPrompt || "A family memory",
          keyword: selectedWord || "Memory",
          mediaType: "audio",
          source: "memory",
        }
      : undefined,
    onRecordingComplete: async (blob, durationSeconds) => {
      const target = captureContext.current;
      if (!target) return;
      const draft = { ...target, blob, durationSeconds };
      draftRef.current = draft;
      setRecordedBlob(blob);
      await saveDraft(draft);
    },
  });
  recorderRef.current = recorder;
  const capturing = [
    "starting",
    "recording",
    "stopping",
    "processing",
  ].includes(recorder.state);
  const unsaved = Boolean(recordedBlob && saveStatus !== "saved");
  const busy =
    capturing ||
    saveStatus === "saving" ||
    unsaved ||
    createMemory.isPending ||
    recovering;

  useEffect(() => {
    if (!recordedBlob) {
      setPlaybackUrl("");
      return;
    }
    const url = URL.createObjectURL(recordedBlob);
    setPlaybackUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recordedBlob]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  useEffect(() => {
    if (!busy) return;
    const preventLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [busy]);

  const resetCapture = () => {
    recorder.resetRecording();
    captureContext.current = null;
    draftRef.current = null;
    setRecordedBlob(null);
    setSaveStatus("idle");
    setSaveError("");
  };
  const closeDialog = () => {
    if (capturing || saveStatus === "saving") {
      toast.info("Stop and finish saving your recording first.");
      return;
    }
    if (unsaved) {
      toast.info("Retry saving, download, or choose Discard before closing.");
      return;
    }
    resetCapture();
    setShowRecordDialog(false);
    setSelectedWord(null);
    setGeneratedPrompt(null);
  };
  const openTopic = async (word: string) => {
    resetCapture();
    setSelectedWord(word);
    setGeneratedPrompt(null);
    setShowRecordDialog(true);
    try {
      const result = await generatePrompt.mutateAsync({
        projectId,
        keyword: word,
      });
      setGeneratedPrompt(result.prompt);
    } catch {
      setGeneratedPrompt(
        `What do you remember most about ${word}? Tell us who was there and how it felt.`
      );
      toast.info(
        "AI is unavailable, so here is a simple question to get you started."
      );
    }
  };
  const startRecording = async () => {
    if (!generatedPrompt || capturing || savingRef.current) return;
    captureContext.current = {
      projectId,
      promptText: generatedPrompt,
      keyword: selectedWord || "Memory",
    };
    await recorder.startRecording();
  };
  const words = wordCloudQuery.data?.words ?? [];
  const memories = memoriesQuery.data ?? [];
  const recordings = (chaptersQuery.data ?? []).filter(
    chapter => chapter.mediaUrl
  );
  const maxCount = Math.max(1, ...words.map(word => word.count));
  const fontSizeFor = (count: number) =>
    Math.round(16 + (count / maxCount) * 28);
  const formatTime = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
          <Cloud className="w-6 h-6 text-primary" />
          Memory Lane
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Write memories and watch the word cloud grow. Choose any word to tell
          a new voice story.
        </p>
      </div>
      {user && (
        <RecordingRecoveryPanel
          ownerId={user.id}
          projectId={projectId}
          disabled={capturing || unsaved || createMemory.isPending}
          onSaved={refreshSavedData}
          onBusyChange={setRecovering}
        />
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <Card className="p-6">
            <h3 className="font-display text-lg font-semibold flex items-center gap-2 mb-3">
              <PenLine className="w-5 h-5 text-primary" />
              Write a Memory
            </h3>
            <p className="text-sm text-muted-foreground mb-3">
              Share a story, place, or thought. Saving adds it to your book and
              grows the word cloud.
            </p>
            <Textarea
              aria-label="Write a memory"
              value={memoryText}
              onChange={event => setMemoryText(event.target.value)}
              disabled={createMemory.isPending}
              placeholder="I remember when Grandma would take us to the zoo every summer..."
              className="min-h-[160px] text-base"
              maxLength={5000}
            />
            <div className="flex items-center justify-between flex-wrap gap-2 mt-3">
              <span className="text-xs text-muted-foreground">
                {memoryText.length}/5000
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    generateSubjects.isPending ||
                    createMemory.isPending ||
                    memoryText.trim().length < 10
                  }
                  onClick={() =>
                    generateSubjects.mutate({
                      projectId,
                      memoryText: memoryText.trim(),
                    })
                  }
                >
                  {generateSubjects.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Brain className="w-4 h-4 mr-2" />
                  )}
                  Generate Subjects
                </Button>
                <Button
                  size="sm"
                  disabled={
                    createMemory.isPending || memoryText.trim().length < 1
                  }
                  onClick={() =>
                    createMemory.mutate({
                      projectId,
                      text: memoryText.trim(),
                      sourceType: "written",
                    })
                  }
                >
                  {createMemory.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 mr-2" />
                  )}
                  {createMemory.isPending ? "Saving..." : "Save Memory"}
                </Button>
              </div>
            </div>
            {createMemory.error && (
              <p role="alert" className="text-sm text-destructive mt-3">
                Not saved: {createMemory.error.message}. Your text has been kept
                here; try again.
              </p>
            )}
          </Card>
          <Card className="p-6">
            <h3 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary" />
              Saved Memories ({memories.length})
            </h3>
            {memoriesQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading memories...
              </p>
            ) : memoriesQuery.error ? (
              <Button variant="outline" onClick={() => memoriesQuery.refetch()}>
                Could not load memories — Retry
              </Button>
            ) : !memories.length ? (
              <p className="text-sm text-muted-foreground py-4">
                No written memories yet. Write one above to get started.
              </p>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto">
                {memories.map(memory => (
                  <div
                    key={memory.id}
                    className="p-3 rounded-lg border border-border"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm flex-1 whitespace-pre-wrap">
                        {memory.text}
                      </p>
                      <button
                        aria-label="Delete memory"
                        disabled={deleteMemory.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Remove this written memory from your book?"
                            )
                          )
                            deleteMemory.mutate({ id: memory.id });
                        }}
                        className="p-2 rounded text-muted-foreground hover:text-destructive focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className="text-[10px]">
                        {memory.sourceType}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(memory.createdAt).toLocaleDateString()}
                      </span>
                      {memoryKeywords(memory.keywords).map((keyword, index) => (
                        <span
                          key={index}
                          className="text-[10px] text-primary bg-primary/5 px-1.5 py-0.5 rounded"
                        >
                          {keyword}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="p-6 min-h-[300px]">
            <h3 className="font-display text-lg font-semibold flex items-center gap-2 mb-4">
              <Cloud className="w-5 h-5 text-primary" />
              Memory Word Cloud
            </h3>
            {wordCloudQuery.isLoading ? (
              <Loader2
                aria-label="Loading word cloud"
                className="w-6 h-6 animate-spin text-primary mx-auto my-12"
              />
            ) : wordCloudQuery.error ? (
              <Button
                variant="outline"
                onClick={() => wordCloudQuery.refetch()}
              >
                Could not load word cloud — Retry
              </Button>
            ) : !words.length ? (
              <p className="text-sm text-muted-foreground py-12 text-center">
                The word cloud grows as you save memories and generate photo
                subjects.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 py-4">
                {words.map(word => (
                  <button
                    key={word.text}
                    type="button"
                    disabled={busy || generatePrompt.isPending}
                    className="font-display font-medium text-primary hover:underline rounded focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                    style={{ fontSize: `${fontSizeFor(word.count)}px` }}
                    title={`Record a story about ${word.text}`}
                    onClick={() => void openTopic(word.text)}
                  >
                    {word.text}
                  </button>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground text-center mt-4 pt-4 border-t border-border">
              Choose a word for an interview question and a short recording.
            </p>
          </Card>
          <Card className="p-6">
            <h3 className="font-display text-lg font-semibold flex items-center gap-2 mb-3">
              <Mic className="w-5 h-5 text-primary" />
              Saved Voice Stories ({recordings.length})
            </h3>
            {chaptersQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading voice stories...
              </p>
            ) : chaptersQuery.error ? (
              <Button variant="outline" onClick={() => chaptersQuery.refetch()}>
                Could not load recordings — Retry
              </Button>
            ) : !recordings.length ? (
              <p className="text-sm text-muted-foreground">
                Your saved recordings will appear here and in the recording
                dashboard.
              </p>
            ) : (
              <div className="space-y-4 max-h-[360px] overflow-y-auto">
                {recordings.map(chapter => (
                  <div
                    key={chapter.id}
                    className="rounded-lg border border-border p-3 space-y-2"
                  >
                    <p className="text-sm font-medium">
                      {chapter.chapterTitle || chapter.promptText}
                    </p>
                    {chapter.mediaType === "video" ? (
                      <video
                        controls
                        preload="metadata"
                        className="w-full rounded-lg"
                        src={chapter.mediaUrl!}
                      />
                    ) : (
                      <audio
                        aria-label={chapter.chapterTitle || "Saved voice story"}
                        controls
                        preload="metadata"
                        className="w-full"
                        src={chapter.mediaUrl!}
                      />
                    )}
                    {chapter.transcript && (
                      <p className="text-xs text-muted-foreground line-clamp-3">
                        {chapter.transcript}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
      <Dialog
        open={showRecordDialog}
        onOpenChange={open => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent
          className="sm:max-w-lg"
          onInteractOutside={event => {
            if (busy) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Mic className="w-5 h-5 text-primary" />
              Record a Story
            </DialogTitle>
            <DialogDescription>
              Stop recording to save this story to your legacy book.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                Memory topic:
              </span>
              <Badge variant="secondary">{selectedWord}</Badge>
            </div>
            <div className="p-4 rounded-xl bg-secondary/30 border border-border">
              <p className="text-xs font-semibold text-primary uppercase tracking-wide mb-2">
                Interview Prompt
              </p>
              {generatePrompt.isPending ? (
                <p className="text-sm text-muted-foreground flex gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Preparing your question...
                </p>
              ) : (
                <p className="text-base leading-relaxed font-medium">
                  {generatedPrompt}
                </p>
              )}
            </div>
            <div
              className="flex flex-col items-center gap-3 py-2"
              aria-live="polite"
            >
              {recorder.draftStatus === "protected" &&
                saveStatus !== "saved" && (
                  <p className="text-sm text-primary">
                    Saved on this device — not yet saved to your book. Browser
                    data can be cleared; keep a download for important stories.
                  </p>
                )}
              {recorder.draftStatus === "saving" && (
                <p className="text-sm text-muted-foreground">
                  Saving a local recording backup…
                </p>
              )}
              {recorder.draftStatus === "unavailable" && (
                <p role="alert" className="text-sm text-destructive">
                  {recorder.draftError || "Local backup is unavailable."} Keep
                  this page open and download your recording if saving fails.
                </p>
              )}
              {!recordedBlob && !capturing && (
                <Button
                  size="lg"
                  onClick={startRecording}
                  disabled={!generatedPrompt || generatePrompt.isPending}
                  className="text-base rounded-xl px-8 py-6"
                >
                  <Mic className="w-6 h-6 mr-3" />
                  Press to Start Talking
                </Button>
              )}
              {recorder.state === "recording" && (
                <>
                  <span className="font-display text-2xl tabular-nums text-primary">
                    {formatTime(recorder.durationSeconds)}
                  </span>
                  <Button
                    size="lg"
                    variant="destructive"
                    onClick={recorder.stopRecording}
                  >
                    <Square className="w-5 h-5 mr-2" />
                    Stop & Save Recording
                  </Button>
                </>
              )}
              {capturing && recorder.state !== "recording" && (
                <p className="flex items-center gap-2 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Preparing recording...
                </p>
              )}
              {saveStatus === "saving" && (
                <p className="flex items-center gap-2 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving your voice story. Keep this window open...
                </p>
              )}
              {playbackUrl && (
                <audio
                  aria-label="Your latest recording"
                  controls
                  src={playbackUrl}
                  className="w-full"
                />
              )}
              {saveStatus === "saved" && (
                <>
                  <p className="text-sm font-semibold text-primary">
                    Saved to your book.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={resetCapture}>
                      Record Another Story
                    </Button>
                    <Button onClick={closeDialog}>Done</Button>
                  </div>
                </>
              )}
              {saveStatus === "error" && (
                <div className="space-y-3 w-full">
                  <p role="alert" className="text-sm text-destructive">
                    Not saved yet: {saveError}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Your audio is still available in this window. Retry, or
                    download a backup before leaving.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => {
                        if (draftRef.current) void saveDraft(draftRef.current);
                      }}
                    >
                      Retry Saving
                    </Button>
                    <Button variant="outline" asChild>
                      <a
                        href={playbackUrl}
                        download={`memory-recording.${recordedBlob?.type.includes("mp4") ? "m4a" : recordedBlob?.type.includes("ogg") ? "ogg" : "webm"}`}
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Download Audio
                      </a>
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Discard this unsaved recording? Download it first if you want to keep it."
                          )
                        ) {
                          void recorder
                            .discardDraft()
                            .then(resetCapture)
                            .catch(() =>
                              toast.error(
                                "Could not remove the device backup. Try again before discarding."
                              )
                            );
                        }
                      }}
                    >
                      Discard
                    </Button>
                  </div>
                </div>
              )}
              {recorder.state === "error" && (
                <p role="alert" className="text-sm text-destructive">
                  {recorder.error}
                </p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
