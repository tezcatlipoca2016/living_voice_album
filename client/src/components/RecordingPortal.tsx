import { useEffect, useState, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Mic,
  Square,
  ChevronLeft,
  ChevronRight,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Volume2,
  FileText,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { StoryContextEditor } from "@/components/StoryContextEditor";
import { FollowUpPrompts } from "@/components/FollowUpPrompts";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  confirmFamilyRecordingSaved,
  familyRecordingStage,
} from "@/lib/familyMode";
import {
  recordingBlobToBase64,
  recordingFileExtension,
  uploadCapturedRecording,
  type PendingRecording,
} from "@/lib/recordingUpload";

interface Chapter {
  id: number;
  promptText: string;
  slotNumber: number;
  photoUrl: string | null;
  mediaUrl: string | null;
  mediaType: "audio" | "video" | null;
  durationSeconds: number | null;
  qrCodeUrl: string | null;
  transcript: string | null;
  transcriptLanguage: string | null;
  chapterTitle: string | null;
  chapterSummary: string | null;
  photoCaption: string | null;
  storyLocation: string | null;
  storyYear: number | null;
  storyDateLabel: string | null;
  status: "empty" | "photo_only" | "audio_only" | "complete";
}

interface RecordingPortalProps {
  projectId: number;
  chapters: Chapter[];
  onChaptersUpdated: () => void;
  initialChapterId?: number;
  onBusyChange?: (busy: boolean) => void;
  simplified?: boolean;
  initialAction?: "record" | "photo";
  photoStory?: boolean;
  disabled?: boolean;
}

export function RecordingPortal({
  projectId,
  chapters,
  onChaptersUpdated,
  initialChapterId,
  onBusyChange,
  simplified = false,
  initialAction = "record",
  photoStory = false,
  disabled = false,
}: RecordingPortalProps) {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const advancedVisible = !photoStory && (!simplified || showMoreOptions);
  const [savedChapterId, setSavedChapterId] = useState<number | null>(null);
  const [savedPhotoChapterId, setSavedPhotoChapterId] = useState<number | null>(
    null
  );
  const [selectedChapterId, setSelectedChapterId] = useState<
    number | undefined
  >(initialChapterId);
  const [recordingMode, setRecordingMode] = useState<"audio" | "video">(
    "audio"
  );
  const [showLiveTranscript, setShowLiveTranscript] = useState(true);
  const [savedLiveTranscript, setSavedLiveTranscript] = useState(false);
  const [pendingRecording, setPendingRecording] =
    useState<PendingRecording | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPhotoSaving, setIsPhotoSaving] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const captureTargetRef = useRef<{
    chapterId: number;
    mediaType: "audio" | "video";
  } | null>(null);
  const pendingRef = useRef<PendingRecording | null>(null);
  const startLockRef = useRef(false);
  const uploadLockRef = useRef(false);
  const photoLockRef = useRef(false);
  const mountedRef = useRef(true);
  const busyCallbackRef = useRef(onBusyChange);
  const updatedCallbackRef = useRef(onChaptersUpdated);
  busyCallbackRef.current = onBusyChange;
  updatedCallbackRef.current = onChaptersUpdated;
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const currentIdx = Math.max(
    0,
    chapters.findIndex(chapter => chapter.id === selectedChapterId)
  );
  const currentChapter = chapters[currentIdx];

  // Live speech is a local draft, never an automatic write to a mutable chapter.
  const speechRecognition = useSpeechRecognition();
  const uploadRecordingMutation = trpc.chapters.uploadRecording.useMutation();
  const updatePhotoMutation = trpc.chapters.updatePhoto.useMutation();
  const saveTranscriptMutation = trpc.chapters.saveTranscript.useMutation({
    onSuccess: () => {
      toast.success("Live transcript saved to the book!");
      setSavedLiveTranscript(true);
      updatedCallbackRef.current();
    },
    onError: err =>
      toast.error(
        "Recording is saved, but the transcript could not be saved: " +
          err.message
      ),
  });
  const transcribeMutation = trpc.chapters.transcribe.useMutation({
    onSuccess: () => {
      toast.success("Transcript generated successfully!");
      updatedCallbackRef.current();
    },
    onError: err =>
      toast.error(
        "Your recording is still saved. Transcription failed; you can try again: " +
          err.message
      ),
  });
  const generateTitleSummaryMutation =
    trpc.chapters.generateTitleSummary.useMutation({
      onSuccess: () => {
        toast.success("Chapter title and summary generated!");
        updatedCallbackRef.current();
      },
      onError: err => toast.error("AI generation failed: " + err.message),
    });

  const saveRecording = async (recording: PendingRecording) => {
    if (uploadLockRef.current) return;
    uploadLockRef.current = true;
    setIsSaving(true);
    setUploadError(null);
    let result: Awaited<ReturnType<typeof uploadRecordingMutation.mutateAsync>>;
    try {
      result = await uploadCapturedRecording(recording, input =>
        uploadRecordingMutation.mutateAsync(input)
      );
      await confirmFamilyRecordingSaved(result, async () => {
        try {
          await markDraftSaved();
        } catch {
          toast.warning(
            "Your recording is saved to your book, but this device's recovery copy could not be cleared yet."
          );
        }
      });
    } catch (error) {
      if (mountedRef.current) {
        const message =
          error instanceof Error ? error.message : "Please try again.";
        setUploadError(message);
        toast.error(
          "Recording not saved. Your capture is kept here for retry or download: " +
            message
        );
      }
      return;
    } finally {
      uploadLockRef.current = false;
      if (mountedRef.current) setIsSaving(false);
    }
    if (!mountedRef.current) return;
    pendingRef.current = null;
    setPendingRecording(null);
    setSavedChapterId(recording.chapterId);
    toast.success("Recording saved!");
    if (result.transcriptionStatus === "failed") {
      toast.warning(
        "Your recording is saved, but its transcript is unavailable. Use Generate Transcript below to retry."
      );
    }
    if (result.qrCodeStatus === "failed") {
      toast.warning(
        "Your recording is saved, but its QR code could not be generated. Playback is still available."
      );
    }
    // The server already attempts audio transcription. Never upload/transcribe twice here.
    updatedCallbackRef.current();
    void utils.auth.trialStatus.invalidate();
    void utils.wordCloud.get.invalidate({ projectId: result.projectId });
  };

  const {
    state,
    error,
    durationSeconds,
    startRecording,
    stopRecording,
    stream,
    draftStatus,
    draftError,
    markDraftSaved,
    discardDraft,
  } = useMediaRecorder({
    mediaType: recordingMode,
    draftContext:
      user && currentChapter
        ? {
            ownerId: user.id,
            projectId,
            chapterId: currentChapter.id,
            promptText: currentChapter.promptText,
            mediaType: recordingMode,
            source: simplified ? "family" : "portal",
          }
        : undefined,
    onRecordingComplete: async (blob, duration) => {
      // useMediaRecorder captures this closure at start, even if chapter props later reorder.
      if (!currentChapter || !mountedRef.current) return;
      const target = { chapterId: currentChapter.id, mediaType: recordingMode };
      speechRecognition.stop();
      const recording: PendingRecording = {
        ...target,
        blob,
        durationSeconds: duration,
      };
      pendingRef.current = recording;
      setPendingRecording(recording);
      await saveRecording(recording);
    },
  });

  const isRecording = state === "recording";
  const isStarting = state === "starting" || isRequesting;
  const isStopping = state === "stopping";
  const isUploading = isSaving || isPhotoSaving;
  const latestUpload =
    uploadRecordingMutation.data?.id === currentChapter?.id
      ? uploadRecordingMutation.data
      : undefined;
  const displayTranscript =
    currentChapter?.transcript ||
    (latestUpload?.transcriptionStatus === "complete"
      ? latestUpload.transcript
      : null);
  const displayTranscriptLanguage =
    currentChapter?.transcriptLanguage || latestUpload?.transcriptLanguage;
  // A failed upload is still unsaved work: keep navigation and parent unmount locked.
  const ownBusy =
    isStarting ||
    isRecording ||
    isStopping ||
    isUploading ||
    isDiscarding ||
    pendingRecording !== null ||
    saveTranscriptMutation.isPending ||
    transcribeMutation.isPending ||
    generateTitleSummaryMutation.isPending;
  const isBusy = disabled || ownBusy;
  const busyRef = useRef(isBusy);
  busyRef.current = isBusy;

  useEffect(() => {
    busyCallbackRef.current?.(ownBusy);
  }, [ownBusy]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      busyCallbackRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    if (initialChapterId !== undefined && !busyRef.current)
      setSelectedChapterId(initialChapterId);
    // A requested chapter change cannot interrupt a capture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChapterId]);

  useEffect(() => {
    if (busyRef.current) return;
    speechRecognition.reset();
    setSavedLiveTranscript(false);
    setShowLiveTranscript(true);
    captureTargetRef.current = null;
    // Only chapter identity changes clear the local draft; capture is pinned separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentChapter?.id]);

  useEffect(() => {
    if (!pendingRecording) {
      setDownloadUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingRecording.blob);
    setDownloadUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingRecording]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
    return () => {
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [stream]);

  useEffect(() => {
    if (state === "error" || state === "idle" || state === "stopped")
      speechRecognition.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    if (!isBusy) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [isBusy]);

  const handleStartRecording = async () => {
    if (
      !currentChapter ||
      busyRef.current ||
      startLockRef.current ||
      disabled ||
      pendingRef.current ||
      photoLockRef.current
    )
      return;
    if (
      currentChapter.mediaUrl &&
      !window.confirm(
        "Replace the recording for this story? The new recording and its transcript will replace the saved recording. Your photo and separately written photo story will stay."
      )
    )
      return;
    startLockRef.current = true;
    setIsRequesting(true);
    busyRef.current = true;
    busyCallbackRef.current?.(true);
    setSelectedChapterId(currentChapter.id);
    const target = { chapterId: currentChapter.id, mediaType: recordingMode };
    captureTargetRef.current = target;
    speechRecognition.stop();
    speechRecognition.reset();
    setSavedLiveTranscript(false);
    setShowLiveTranscript(true);
    setUploadError(null);
    setSavedChapterId(null);
    try {
      const started = await startRecording();
      if (!mountedRef.current || captureTargetRef.current !== target) return;
      if (started && speechRecognition.isSupported) {
        speechRecognition.start();
      } else if (!started) {
        startLockRef.current = false;
        captureTargetRef.current = null;
        busyCallbackRef.current?.(false);
      }
    } finally {
      if (captureTargetRef.current === target) startLockRef.current = false;
      if (
        mountedRef.current &&
        (captureTargetRef.current === target ||
          captureTargetRef.current === null)
      )
        setIsRequesting(false);
    }
  };

  const handleStopRecording = () => {
    speechRecognition.stop();
    stopRecording();
  };

  const discardRecording = async () => {
    if (uploadLockRef.current) return;
    if (
      !window.confirm(
        "Discard this recording? This removes its on-device recovery copy too. Download a backup first if you want to keep it."
      )
    )
      return;
    setIsDiscarding(true);
    // discardDraft cancels capture and explicitly deletes its journal. Calling
    // reset first would detach the draft ID before the deletion can see it.
    try {
      await discardDraft();
    } catch {
      toast.error(
        "The recovery copy could not be removed. Please try discarding again."
      );
      return;
    } finally {
      if (mountedRef.current) setIsDiscarding(false);
    }
    captureTargetRef.current = null;
    pendingRef.current = null;
    startLockRef.current = false;
    setIsRequesting(false);
    speechRecognition.stop();
    speechRecognition.reset();
    setPendingRecording(null);
    setUploadError(null);
    setSavedLiveTranscript(false);
  };

  const handlePhotoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !currentChapter || busyRef.current || photoLockRef.current)
      return;
    const chapterId = currentChapter.id;
    photoLockRef.current = true;
    busyRef.current = true;
    busyCallbackRef.current?.(true);
    setIsPhotoSaving(true);
    try {
      const photoData = await recordingBlobToBase64(file);
      await updatePhotoMutation.mutateAsync({
        chapterId,
        photoData,
        contentType: file.type || "image/jpeg",
      });
      setSavedPhotoChapterId(chapterId);
      toast.success("Photo uploaded successfully!");
      updatedCallbackRef.current();
    } catch (error) {
      toast.error(
        "Failed to upload photo: " +
          (error instanceof Error ? error.message : "Please try again.")
      );
    } finally {
      photoLockRef.current = false;
      if (mountedRef.current) setIsPhotoSaving(false);
    }
  };

  const selectChapter = (index: number) => {
    if (
      busyRef.current ||
      startLockRef.current ||
      photoLockRef.current ||
      pendingRef.current
    )
      return;
    setSelectedChapterId(chapters[index]?.id);
  };
  const goPrev = () => {
    if (currentIdx > 0) selectChapter(currentIdx - 1);
  };
  const goNext = () => {
    if (currentIdx < chapters.length - 1) selectChapter(currentIdx + 1);
  };
  const stage = familyRecordingStage({
    starting: isStarting,
    recording: isRecording,
    stopping: isStopping,
    uploading: isSaving,
    pending: pendingRecording !== null,
    saved:
      savedChapterId === currentChapter?.id ||
      Boolean(currentChapter?.mediaUrl),
  });
  const photoOnlyView =
    simplified && initialAction === "photo" && !showMoreOptions;

  if (!currentChapter) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <AlertCircle className="w-12 h-12 text-muted-foreground mb-4" />
        <p className="text-xl text-foreground font-medium">No chapters yet</p>
        <p className="text-muted-foreground mt-2">
          Chapters will appear here once your project is set up.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {simplified && !photoStory && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            size="lg"
            className="min-h-12 text-base"
            disabled={isBusy}
            aria-expanded={showMoreOptions}
            onClick={() => setShowMoreOptions(!showMoreOptions)}
          >
            {showMoreOptions ? "Hide more options" : "More options"}
          </Button>
        </div>
      )}
      {!photoOnlyView && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border bg-primary/5 p-5 text-center space-y-2"
        >
          <p className="text-xl font-semibold">{stage.label}</p>
          <p className="text-base text-muted-foreground">{stage.description}</p>
          {(isRecording || pendingRecording) && (
            <p className="text-sm text-muted-foreground">
              {draftStatus === "protected"
                ? "On-device recovery copy protected in this browser."
                : draftStatus === "saving"
                  ? "Protecting an on-device recovery copy…"
                  : "Keep this page open until the upload is confirmed."}
            </p>
          )}
        </div>
      )}
      {draftStatus === "unavailable" && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-base"
        >
          <strong>On-device recovery is unavailable.</strong>{" "}
          {draftError || "Your browser could not protect a recovery copy."} Keep
          this page open until your recording is saved. If saving fails,
          download a backup before leaving.
        </div>
      )}
      {/* ─── Prompt Carousel ─── */}
      {!photoStory && (
        <div className="flex flex-col items-center">
          {/* Progress indicator */}
          {advancedVisible && (
            <>
              <div className="flex items-center gap-2 mb-6">
                <span className="text-lg font-semibold text-foreground">
                  Chapter {currentIdx + 1}
                </span>
                <span className="text-muted-foreground">
                  of {chapters.length}
                </span>
              </div>

              {/* Navigation arrows */}
              <div className="flex items-center gap-4 mb-6">
                <button
                  onClick={goPrev}
                  disabled={isBusy || currentIdx === 0}
                  className="flex items-center justify-center w-12 h-12 rounded-full border-2 border-border hover:border-primary hover:bg-primary/5 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label="Previous prompt"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>

                {/* Dot indicators */}
                <div className="flex items-center gap-1.5">
                  {chapters.map((ch, i) => (
                    <button
                      key={ch.id}
                      onClick={() => selectChapter(i)}
                      disabled={isBusy}
                      className={`h-2.5 rounded-full transition-all ${
                        i === currentIdx
                          ? "w-8 bg-primary"
                          : ch.status === "complete"
                            ? "w-2.5 bg-primary/40"
                            : "w-2.5 bg-border"
                      }`}
                      aria-label={`Go to chapter ${i + 1}`}
                    />
                  ))}
                </div>

                <button
                  onClick={goNext}
                  disabled={isBusy || currentIdx === chapters.length - 1}
                  className="flex items-center justify-center w-12 h-12 rounded-full border-2 border-border hover:border-primary hover:bg-primary/5 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label="Next prompt"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
            </>
          )}

          {/* Prompt card */}
          <div className="w-full max-w-2xl rounded-3xl border-2 border-border bg-card shadow-sm p-8 md:p-12 text-center">
            {/* Category badge */}
            <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-primary/8 border border-primary/15 mb-6">
              <span className="text-sm font-semibold text-primary uppercase tracking-wider">
                Story Prompt
              </span>
            </div>

            {/* Prompt text — large, high-contrast */}
            <p className="font-display text-3xl md:text-4xl lg:text-5xl font-medium text-foreground leading-tight">
              "{currentChapter.promptText}"
            </p>

            {/* Status indicators */}
            <div className="flex items-center justify-center gap-6 mt-8">
              <div className="flex items-center gap-2">
                {currentChapter.photoUrl ? (
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-muted-foreground/50" />
                )}
                <span
                  className={`text-sm font-medium ${currentChapter.photoUrl ? "text-primary" : "text-muted-foreground"}`}
                >
                  Photo
                </span>
              </div>
              <div className="flex items-center gap-2">
                {currentChapter.mediaUrl ? (
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-muted-foreground/50" />
                )}
                <span
                  className={`text-sm font-medium ${currentChapter.mediaUrl ? "text-primary" : "text-muted-foreground"}`}
                >
                  Recording
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Video Preview (only when recording video) ─── */}
      {recordingMode === "video" && isRecording && (
        <div className="flex justify-center">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="rounded-2xl border-2 border-border shadow-lg max-w-md w-full"
          />
        </div>
      )}

      {/* ─── Recording Controls ─── */}
      {!photoOnlyView && (
        <>
          <div className="flex flex-col items-center gap-6">
            {/* Mode toggle */}
            {advancedVisible && !isRecording && (
              <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-secondary/60 border border-border">
                <button
                  onClick={() => {
                    if (!busyRef.current) setRecordingMode("audio");
                  }}
                  disabled={isBusy}
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl text-base font-semibold transition-all ${
                    recordingMode === "audio"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mic className="w-5 h-5" />
                  Audio Only
                </button>
                <button
                  onClick={() => {
                    if (!busyRef.current) setRecordingMode("video");
                  }}
                  disabled={isBusy}
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl text-base font-semibold transition-all ${
                    recordingMode === "video"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Camera className="w-5 h-5" />
                  Video
                </button>
              </div>
            )}

            {/* Timer display */}
            {isRecording && (
              <div className="flex items-center gap-3 px-6 py-3 rounded-full bg-destructive/10 border border-destructive/20">
                <div className="w-3 h-3 rounded-full bg-destructive animate-pulse" />
                <span className="text-xl font-semibold text-foreground tabular-nums">
                  {formatDuration(durationSeconds)}
                </span>
              </div>
            )}

            {/* Main recording button — "Press to Start Talking" */}
            {!isRecording ? (
              <button
                onClick={handleStartRecording}
                disabled={isBusy}
                className="group flex flex-col items-center gap-3 disabled:opacity-50"
              >
                <div className="flex items-center justify-center w-32 h-32 rounded-full bg-primary shadow-2xl group-hover:shadow-primary/30 group-active:scale-95 transition-all duration-200">
                  {isUploading || isStarting || isStopping ? (
                    <Loader2 className="w-12 h-12 text-primary-foreground animate-spin" />
                  ) : (
                    <Mic className="w-12 h-12 text-primary-foreground" />
                  )}
                </div>
                <span className="text-xl font-bold text-primary">
                  {isStarting
                    ? "Starting microphone..."
                    : isSaving
                      ? "Saving recording..."
                      : isStopping
                        ? "Finishing recording..."
                        : "Press to Start Talking"}
                </span>
              </button>
            ) : (
              <button
                onClick={handleStopRecording}
                className="group flex flex-col items-center gap-3"
              >
                <div className="flex items-center justify-center w-32 h-32 rounded-full bg-destructive shadow-2xl group-active:scale-95 transition-all duration-200">
                  <Square
                    className="w-10 h-10 text-destructive-foreground"
                    fill="currentColor"
                  />
                </div>
                <span className="text-xl font-bold text-destructive">
                  Press to Stop
                </span>
              </button>
            )}

            {(isStarting || isRecording) && (
              <Button
                variant="ghost"
                className="min-h-12 text-base"
                disabled={isDiscarding}
                onClick={() => void discardRecording()}
              >
                {isStarting
                  ? "Cancel microphone request"
                  : "Cancel and discard recording"}
              </Button>
            )}

            {pendingRecording && !isSaving && (
              <div
                role="alert"
                className="max-w-lg rounded-xl border border-destructive/30 p-5 text-center space-y-3"
              >
                <p className="font-semibold">
                  Your recording has not been saved yet.
                </p>
                <p className="text-sm text-muted-foreground">
                  {uploadError ||
                    "Keep this page open and retry, or download a backup before leaving."}
                </p>
                <p className="text-sm text-muted-foreground">
                  Duration: {formatDuration(pendingRecording.durationSeconds)}
                </p>
                {downloadUrl &&
                  (pendingRecording.mediaType === "video" ? (
                    <video
                      src={downloadUrl}
                      controls
                      className="w-full rounded-lg"
                    />
                  ) : (
                    <audio src={downloadUrl} controls className="w-full" />
                  ))}
                <div className="flex flex-wrap justify-center gap-3">
                  <Button
                    disabled={isDiscarding}
                    className="min-h-12 text-base"
                    onClick={() => void saveRecording(pendingRecording)}
                  >
                    Retry saving
                  </Button>
                  {downloadUrl && (
                    <a
                      className="inline-flex items-center text-sm underline"
                      href={downloadUrl}
                      download={`chapter-${pendingRecording.chapterId}.${recordingFileExtension(pendingRecording.blob.type)}`}
                    >
                      Download backup
                    </a>
                  )}
                  <Button
                    variant="outline"
                    className="min-h-12 text-base"
                    disabled={isDiscarding}
                    onClick={() => void discardRecording()}
                  >
                    Discard recording
                  </Button>
                </div>
              </div>
            )}

            {/* Error display */}
            {error && (
              <div className="max-w-md text-center px-6 py-4 rounded-xl bg-destructive/8 border border-destructive/20">
                <p className="text-sm text-destructive font-medium">{error}</p>
              </div>
            )}

            {/* Upload status */}
            {isSaving && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving your recording...
              </div>
            )}
          </div>
        </>
      )}

      {/* ─── Live Speech-to-Text Transcript ─── */}
      {advancedVisible &&
        (isRecording || (speechRecognition.finalTranscript && !isRecording)) &&
        showLiveTranscript && (
          <div className="flex flex-col items-center gap-4 pt-4 border-t border-border/40">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <h3 className="text-lg font-semibold text-foreground">
                Live Transcript
              </h3>
              {isRecording && speechRecognition.isListening && (
                <span className="flex items-center gap-1.5 text-xs text-primary font-medium">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  Listening...
                </span>
              )}
              {!speechRecognition.isSupported && (
                <span className="text-xs text-muted-foreground">
                  (Live transcription not supported in this browser — AI
                  transcript will be generated after recording)
                </span>
              )}
            </div>

            {speechRecognition.isSupported && (
              <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-card p-6 md:p-8 min-h-[120px]">
                {speechRecognition.error && (
                  <p className="text-sm text-destructive mb-2">
                    {speechRecognition.error}
                  </p>
                )}
                <p className="text-base text-foreground leading-relaxed whitespace-pre-wrap font-light">
                  {speechRecognition.finalTranscript}
                  {speechRecognition.isListening && (
                    <span className="text-muted-foreground italic">
                      {speechRecognition.interimTranscript}
                    </span>
                  )}
                  {!speechRecognition.finalTranscript &&
                    !speechRecognition.interimTranscript &&
                    !speechRecognition.isListening && (
                      <span className="text-muted-foreground text-sm">
                        Your spoken words will appear here in real-time as you
                        talk.
                      </span>
                    )}
                </p>
                {speechRecognition.finalTranscript && !isRecording && (
                  <div className="mt-4 pt-4 border-t border-border/40 flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      {savedLiveTranscript
                        ? "Saved to the book!"
                        : pendingRecording
                          ? "Draft kept locally until your recording is saved."
                          : "Local draft — save it below if you want to use it in your book."}
                    </p>
                    {!savedLiveTranscript &&
                      captureTargetRef.current?.chapterId ===
                        currentChapter.id && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => {
                            const chapterId =
                              captureTargetRef.current?.chapterId;
                            if (
                              chapterId === undefined ||
                              busyRef.current ||
                              pendingRef.current
                            )
                              return;
                            saveTranscriptMutation.mutate({
                              chapterId,
                              transcript: speechRecognition.finalTranscript,
                            });
                          }}
                        >
                          {saveTranscriptMutation.isPending
                            ? "Saving..."
                            : "Use live transcript"}
                        </Button>
                      )}
                    <button
                      onClick={() => setShowLiveTranscript(false)}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

      {/* ─── Photo Upload ─── */}
      {!photoStory && (
        <div className="flex flex-col items-center gap-4 pt-4 border-t border-border/40">
          <h3 className="text-lg font-semibold text-foreground">
            {simplified ? "Add a Photo" : "Add a Photo for This Chapter"}
          </h3>
          {isPhotoSaving && (
            <p role="status" className="text-base flex items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Uploading your photo — please keep this page open.
            </p>
          )}
          {savedPhotoChapterId === currentChapter.id && !isPhotoSaving && (
            <p role="status" className="text-lg font-semibold text-primary">
              Photo saved to your book.
            </p>
          )}
          {currentChapter.photoUrl ? (
            <div className="flex flex-col items-center gap-3">
              <img
                src={currentChapter.photoUrl}
                alt="Chapter photo"
                className="max-w-xs rounded-2xl border-2 border-border shadow-sm"
              />
              <Button
                variant="outline"
                onClick={() => photoInputRef.current?.click()}
                disabled={isBusy}
                className="min-h-12 text-base"
              >
                <Camera className="w-4 h-4 mr-2" />
                Replace Photo
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="lg"
              onClick={() => photoInputRef.current?.click()}
              disabled={isBusy}
              className="text-base px-8 py-5 h-auto rounded-2xl"
            >
              <Camera className="w-5 h-5 mr-2" />
              Upload Photo
            </Button>
          )}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            className="hidden"
          />
        </div>
      )}

      {advancedVisible && (
        <StoryContextEditor
          chapter={currentChapter}
          onUpdated={onChaptersUpdated}
        />
      )}

      {/* ─── Recording Playback (if completed) ─── */}
      {currentChapter.mediaUrl && !isRecording && (
        <div className="flex flex-col items-center gap-3 pt-4 border-t border-border/40">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-primary" />
            Your Recording
          </h3>
          <p className="text-sm text-muted-foreground">
            Duration: {formatDuration(currentChapter.durationSeconds || 0)}
          </p>
          {currentChapter.mediaType === "video" ? (
            <video
              src={currentChapter.mediaUrl}
              controls
              className="max-w-md rounded-2xl border-2 border-border shadow-sm w-full"
            />
          ) : (
            <audio
              src={currentChapter.mediaUrl}
              controls
              className="w-full max-w-md"
            />
          )}
          {advancedVisible && currentChapter.qrCodeUrl && (
            <div className="flex flex-col items-center gap-2 mt-4">
              <img
                src={currentChapter.qrCodeUrl}
                alt="QR code for this chapter"
                className="w-32 h-32 rounded-lg border border-border bg-white p-2"
              />
              <p className="text-xs text-muted-foreground">
                QR code for the printed book
              </p>
            </div>
          )}
        </div>
      )}

      {/* ─── AI Transcript Section ─── */}
      {advancedVisible && currentChapter.mediaUrl && !isRecording && (
        <div className="flex flex-col items-center gap-4 pt-4 border-t border-border/40">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            Story Transcript
          </h3>

          {latestUpload?.transcriptionStatus === "failed" &&
            !transcribeMutation.isSuccess && (
              <p
                role="status"
                className="text-sm text-muted-foreground text-center max-w-md"
              >
                Your recording is saved. Its transcript could not be generated:{" "}
                {latestUpload.transcriptionError || "Please retry below."}
              </p>
            )}

          {displayTranscript ? (
            <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-card p-6 md:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-4 h-4 text-primary/60" />
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  AI-Generated Transcript
                </span>
                {displayTranscriptLanguage && (
                  <span className="text-xs text-muted-foreground ml-auto">
                    Language: {displayTranscriptLanguage}
                  </span>
                )}
              </div>
              <p className="text-base text-foreground leading-relaxed whitespace-pre-wrap font-light">
                {displayTranscript}
              </p>
              <p className="text-xs text-muted-foreground mt-4 pt-4 border-t border-border/40">
                This transcript will be printed in your legacy book alongside
                the photo and QR code.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-muted-foreground text-center max-w-md">
                No transcript yet. Generate one automatically from your
                recording using AI.
              </p>
              <Button
                variant="outline"
                size="lg"
                onClick={() =>
                  transcribeMutation.mutate({ chapterId: currentChapter.id })
                }
                disabled={isBusy}
                className="text-base px-8 py-5 h-auto rounded-2xl"
              >
                {transcribeMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Transcribing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 mr-2" />
                    Generate Transcript
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ─── AI Chapter Title & Summary Section ─── */}
      {advancedVisible && displayTranscript && !isRecording && (
        <div className="flex flex-col items-center gap-4 pt-4 border-t border-border/40">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" />
            Chapter Title & Summary
          </h3>

          {currentChapter.chapterTitle && currentChapter.chapterSummary ? (
            <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-card p-6 md:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-4 h-4 text-primary/60" />
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  AI-Generated Chapter Title
                </span>
              </div>
              <h4 className="font-display text-2xl font-semibold text-foreground mb-4">
                {currentChapter.chapterTitle}
              </h4>
              <div className="flex items-center gap-2 mb-3">
                <FileText className="w-4 h-4 text-primary/60" />
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Summary
                </span>
              </div>
              <p className="text-base text-foreground leading-relaxed font-light italic">
                {currentChapter.chapterSummary}
              </p>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-border/40">
                <p className="text-xs text-muted-foreground">
                  This title and summary will appear in your printed legacy
                  book.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    generateTitleSummaryMutation.mutate({
                      chapterId: currentChapter.id,
                    })
                  }
                  disabled={isBusy}
                  className="text-xs"
                >
                  {generateTitleSummaryMutation.isPending ? (
                    <>
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />{" "}
                      Regenerating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3 mr-1" /> Regenerate
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-muted-foreground text-center max-w-md">
                Automatically generate an elegant chapter title and brief
                summary from your transcript using AI.
              </p>
              <Button
                variant="default"
                size="lg"
                onClick={() =>
                  generateTitleSummaryMutation.mutate({
                    chapterId: currentChapter.id,
                  })
                }
                disabled={isBusy}
                className="text-base px-8 py-5 h-auto rounded-2xl"
              >
                {generateTitleSummaryMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Generating Title & Summary...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 mr-2" />
                    Generate Chapter Title & Summary
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {advancedVisible && displayTranscript && !isRecording && (
        <FollowUpPrompts chapterId={currentChapter.id} />
      )}
    </div>
  );
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
