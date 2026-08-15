import { useEffect, useState, useCallback, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Mic,
  MicOff,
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
}

export function RecordingPortal({
  projectId,
  chapters,
  onChaptersUpdated,
}: RecordingPortalProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [recordingMode, setRecordingMode] = useState<"audio" | "video">("audio");
  const [showVideoPreview, setShowVideoPreview] = useState(false);
  const [showLiveTranscript, setShowLiveTranscript] = useState(true);
  const [savedLiveTranscript, setSavedLiveTranscript] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const uploadRecordingMutation = trpc.chapters.uploadRecording.useMutation({
    onSuccess: () => {
      toast.success("Recording saved! Transcribing your story...");
      onChaptersUpdated();
    },
    onError: (err) => {
      toast.error("Failed to save recording: " + err.message);
    },
  });

  const saveTranscriptMutation = trpc.chapters.saveTranscript.useMutation({
    onSuccess: () => {
      toast.success("Live transcript saved to the book!");
      setSavedLiveTranscript(true);
      onChaptersUpdated();
    },
    onError: (err) => {
      toast.error("Failed to save transcript: " + err.message);
    },
  });

  // Live speech recognition for real-time transcription
  const speechRecognition = useSpeechRecognition({
    onFinalResult: (text) => {
      // Auto-save the transcript as it builds up
      if (currentChapter && text.trim().length > 10) {
        saveTranscriptMutation.mutate({
          chapterId: currentChapter.id,
          transcript: text,
        });
      }
    },
  });

  const transcribeMutation = trpc.chapters.transcribe.useMutation({
    onSuccess: () => {
      toast.success("Transcript generated successfully!");
      onChaptersUpdated();
    },
    onError: (err) => {
      toast.error("Transcription failed: " + err.message);
    },
  });

  const generateTitleSummaryMutation = trpc.chapters.generateTitleSummary.useMutation({
    onSuccess: () => {
      toast.success("Chapter title and summary generated!");
      onChaptersUpdated();
    },
    onError: (err) => {
      toast.error("AI generation failed: " + err.message);
    },
  });

  const updatePhotoMutation = trpc.chapters.updatePhoto.useMutation({
    onSuccess: () => {
      toast.success("Photo uploaded successfully!");
      onChaptersUpdated();
    },
    onError: (err) => {
      toast.error("Failed to upload photo: " + err.message);
    },
  });

  const { state, error, durationSeconds, startRecording, stopRecording, stream } =
    useMediaRecorder({
      mediaType: recordingMode,
      onRecordingComplete: (blob, duration) => {
        handleUploadRecording(blob, duration);
      },
    });

  const currentChapter = chapters[currentIdx];

  // Start/stop live speech recognition alongside recording
  const handleStartRecording = useCallback(() => {
    speechRecognition.reset();
    setSavedLiveTranscript(false);
    startRecording();
    if (speechRecognition.isSupported) {
      speechRecognition.start();
    }
  }, [startRecording, speechRecognition]);

  const handleStopRecording = useCallback(() => {
    stopRecording();
    if (speechRecognition.isListening) {
      speechRecognition.stop();
    }
    // Save final live transcript if we have one
    if (currentChapter && speechRecognition.finalTranscript.trim().length > 10) {
      saveTranscriptMutation.mutate({
        chapterId: currentChapter.id,
        transcript: speechRecognition.finalTranscript,
      });
    }
  }, [stopRecording, speechRecognition, currentChapter, saveTranscriptMutation]);

  // Attach stream to video preview
  useEffect(() => {
    if (videoRef.current && stream && recordingMode === "video") {
      videoRef.current.srcObject = stream;
    }
  }, [stream, recordingMode]);

  const handleUploadRecording = useCallback(
    async (blob: Blob, duration: number) => {
      if (!currentChapter) return;

      // Convert blob to base64
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = (reader.result as string).split(",")[1];
        const contentType =
          recordingMode === "video" ? "video/webm" : "audio/webm";

        uploadRecordingMutation.mutate({
          chapterId: currentChapter.id,
          mediaData: base64Data,
          mediaType: recordingMode,
          contentType,
          durationSeconds: duration,
        });
      };
      reader.readAsDataURL(blob);
    },
    [currentChapter, recordingMode, uploadRecordingMutation],
  );

  const handlePhotoUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !currentChapter) return;

      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = (reader.result as string).split(",")[1];
        const contentType = file.type || "image/jpeg";

        updatePhotoMutation.mutate({
          chapterId: currentChapter.id,
          photoData: base64Data,
          contentType,
        });
      };
      reader.readAsDataURL(file);
    },
    [currentChapter, updatePhotoMutation],
  );

  const goPrev = () => {
    if (currentIdx > 0) setCurrentIdx(currentIdx - 1);
  };

  const goNext = () => {
    if (currentIdx < chapters.length - 1) setCurrentIdx(currentIdx + 1);
  };

  if (!currentChapter) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <AlertCircle className="w-12 h-12 text-muted-foreground mb-4" />
        <p className="text-xl text-foreground font-medium">
          No chapters yet
        </p>
        <p className="text-muted-foreground mt-2">
          Chapters will appear here once your project is set up.
        </p>
      </div>
    );
  }

  const isRecording = state === "recording";
  const isUploading = uploadRecordingMutation.isPending || updatePhotoMutation.isPending;

  return (
    <div className="flex flex-col gap-8">
      {/* ─── Prompt Carousel ─── */}
      <div className="flex flex-col items-center">
        {/* Progress indicator */}
        <div className="flex items-center gap-2 mb-6">
          <span className="text-lg font-semibold text-foreground">
            Chapter {currentIdx + 1}
          </span>
          <span className="text-muted-foreground">of {chapters.length}</span>
        </div>

        {/* Navigation arrows */}
        <div className="flex items-center gap-4 mb-6">
          <button
            onClick={goPrev}
            disabled={currentIdx === 0}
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
                onClick={() => setCurrentIdx(i)}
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
            disabled={currentIdx === chapters.length - 1}
            className="flex items-center justify-center w-12 h-12 rounded-full border-2 border-border hover:border-primary hover:bg-primary/5 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Next prompt"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>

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
              <span className={`text-sm font-medium ${currentChapter.photoUrl ? "text-primary" : "text-muted-foreground"}`}>
                Photo
              </span>
            </div>
            <div className="flex items-center gap-2">
              {currentChapter.mediaUrl ? (
                <CheckCircle2 className="w-5 h-5 text-primary" />
              ) : (
                <AlertCircle className="w-5 h-5 text-muted-foreground/50" />
              )}
              <span className={`text-sm font-medium ${currentChapter.mediaUrl ? "text-primary" : "text-muted-foreground"}`}>
                Recording
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Video Preview (only when recording video) ─── */}
      {recordingMode === "video" && (isRecording || showVideoPreview) && (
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
      <div className="flex flex-col items-center gap-6">
        {/* Mode toggle */}
        {!isRecording && (
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-secondary/60 border border-border">
            <button
              onClick={() => setRecordingMode("audio")}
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
              onClick={() => setRecordingMode("video")}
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
            disabled={isUploading}
            className="group flex flex-col items-center gap-3 disabled:opacity-50"
          >
            <div className="flex items-center justify-center w-32 h-32 rounded-full bg-primary shadow-2xl group-hover:shadow-primary/30 group-active:scale-95 transition-all duration-200">
              {isUploading ? (
                <Loader2 className="w-12 h-12 text-primary-foreground animate-spin" />
              ) : (
                <Mic className="w-12 h-12 text-primary-foreground" />
              )}
            </div>
            <span className="text-xl font-bold text-primary">
              Press to Start Talking
            </span>
          </button>
        ) : (
          <button
            onClick={handleStopRecording}
            className="group flex flex-col items-center gap-3"
          >
            <div className="flex items-center justify-center w-32 h-32 rounded-full bg-destructive shadow-2xl group-active:scale-95 transition-all duration-200">
              <Square className="w-10 h-10 text-destructive-foreground" fill="currentColor" />
            </div>
            <span className="text-xl font-bold text-destructive">
              Press to Stop
            </span>
          </button>
        )}

        {/* Error display */}
        {error && (
          <div className="max-w-md text-center px-6 py-4 rounded-xl bg-destructive/8 border border-destructive/20">
            <p className="text-sm text-destructive font-medium">{error}</p>
          </div>
        )}

        {/* Upload status */}
        {uploadRecordingMutation.isPending && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving your recording...
          </div>
        )}
      </div>

      {/* ─── Live Speech-to-Text Transcript ─── */}
      {(isRecording || (speechRecognition.finalTranscript && !isRecording)) && showLiveTranscript && (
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
                (Live transcription not supported in this browser — AI transcript will be generated after recording)
              </span>
            )}
          </div>

          {speechRecognition.isSupported && (
            <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-card p-6 md:p-8 min-h-[120px]">
              {speechRecognition.error && (
                <p className="text-sm text-destructive mb-2">{speechRecognition.error}</p>
              )}
              <p className="text-base text-foreground leading-relaxed whitespace-pre-wrap font-light">
                {speechRecognition.finalTranscript}
                {speechRecognition.isListening && (
                  <span className="text-muted-foreground italic">
                    {speechRecognition.interimTranscript}
                  </span>
                )}
                {!speechRecognition.finalTranscript && !speechRecognition.interimTranscript && !speechRecognition.isListening && (
                  <span className="text-muted-foreground text-sm">
                    Your spoken words will appear here in real-time as you talk.
                  </span>
                )}
              </p>
              {speechRecognition.finalTranscript && !isRecording && (
                <div className="mt-4 pt-4 border-t border-border/40 flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    {savedLiveTranscript ? "Saved to the book!" : "Auto-saving to your book..."}
                  </p>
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
      <div className="flex flex-col items-center gap-4 pt-4 border-t border-border/40">
        <h3 className="text-lg font-semibold text-foreground">
          Add a Photo for This Chapter
        </h3>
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
              disabled={isUploading}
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
            disabled={isUploading}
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

      <StoryContextEditor chapter={currentChapter} onUpdated={onChaptersUpdated} />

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
          {currentChapter.qrCodeUrl && (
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
      {currentChapter.mediaUrl && !isRecording && (
        <div className="flex flex-col items-center gap-4 pt-4 border-t border-border/40">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            Story Transcript
          </h3>

          {currentChapter.transcript ? (
            <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-card p-6 md:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-4 h-4 text-primary/60" />
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  AI-Generated Transcript
                </span>
                {currentChapter.transcriptLanguage && (
                  <span className="text-xs text-muted-foreground ml-auto">
                    Language: {currentChapter.transcriptLanguage}
                  </span>
                )}
              </div>
              <p className="text-base text-foreground leading-relaxed whitespace-pre-wrap font-light">
                {currentChapter.transcript}
              </p>
              <p className="text-xs text-muted-foreground mt-4 pt-4 border-t border-border/40">
                This transcript will be printed in your legacy book alongside the photo and QR code.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-muted-foreground text-center max-w-md">
                No transcript yet. Generate one automatically from your recording using AI.
              </p>
              <Button
                variant="outline"
                size="lg"
                onClick={() => transcribeMutation.mutate({ chapterId: currentChapter.id })}
                disabled={transcribeMutation.isPending}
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
      {currentChapter.transcript && !isRecording && (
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
                  This title and summary will appear in your printed legacy book.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => generateTitleSummaryMutation.mutate({ chapterId: currentChapter.id })}
                  disabled={generateTitleSummaryMutation.isPending}
                  className="text-xs"
                >
                  {generateTitleSummaryMutation.isPending ? (
                    <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Regenerating...</>
                  ) : (
                    <><Sparkles className="w-3 h-3 mr-1" /> Regenerate</>
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-muted-foreground text-center max-w-md">
                Automatically generate an elegant chapter title and brief summary from your transcript using AI.
              </p>
              <Button
                variant="default"
                size="lg"
                onClick={() => generateTitleSummaryMutation.mutate({ chapterId: currentChapter.id })}
                disabled={generateTitleSummaryMutation.isPending}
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

      {currentChapter.transcript && !isRecording && <FollowUpPrompts chapterId={currentChapter.id} />}
    </div>
  );
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
