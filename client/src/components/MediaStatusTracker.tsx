import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  AlertCircle,
  Camera,
  Mic,
  ImageIcon,
  ArrowRight,
  FileText,
  Sparkles,
} from "lucide-react";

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
  status: "empty" | "photo_only" | "audio_only" | "complete";
}

interface MediaStatusTrackerProps {
  chapters: Chapter[];
  onRecordNow: (chapterId: number) => void;
}

export function MediaStatusTracker({
  chapters,
  onRecordNow,
}: MediaStatusTrackerProps) {
  const completedCount = chapters.filter(c => c.status === "complete").length;
  const totalCount = chapters.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Progress summary */}
      <div className="flex items-center justify-between gap-4 p-5 rounded-2xl bg-secondary/40 border border-border/50">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-foreground">
            Book Progress
          </span>
          <span className="text-2xl font-display font-semibold text-primary">
            {completedCount} / {totalCount} chapters complete
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-32 h-3 rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {progressPercent}%
          </span>
        </div>
      </div>

      {/* Chapter grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {chapters.map(chapter => {
          const hasPhoto = !!chapter.photoUrl;
          const hasAudio = !!chapter.mediaUrl;
          const isComplete = chapter.status === "complete";

          return (
            <div
              key={chapter.id}
              className={`rounded-2xl border-2 p-5 transition-all ${
                isComplete
                  ? "border-primary/20 bg-primary/5"
                  : "border-border/50 bg-card/50"
              }`}
            >
              {/* Slot number and status */}
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Slot {chapter.slotNumber}
                </span>
                {isComplete ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                    <CheckCircle2 className="w-4 h-4" />
                    Complete
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                    <AlertCircle className="w-4 h-4" />
                    In Progress
                  </span>
                )}
              </div>

              {/* Prompt text (truncated) */}
              <p className="text-sm text-foreground leading-snug mb-4 line-clamp-2">
                {chapter.promptText}
              </p>

              {/* Status indicators */}
              <div className="flex flex-col gap-2.5">
                {/* Photo status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {hasPhoto ? (
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-muted-foreground/50" />
                    )}
                    <span
                      className={`text-sm font-medium ${
                        hasPhoto ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      Photo {hasPhoto ? "Uploaded" : "Missing"}
                    </span>
                  </div>
                  {hasPhoto && (
                    <img
                      src={chapter.photoUrl!}
                      alt="Thumbnail"
                      className="w-10 h-10 rounded-lg object-cover border border-border"
                    />
                  )}
                </div>

                {/* Audio status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {hasAudio ? (
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    ) : (
                      <Mic className="w-4 h-4 text-muted-foreground/50" />
                    )}
                    <span
                      className={`text-sm font-medium ${
                        hasAudio ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {hasAudio
                        ? `Audio Recorded (${formatDuration(chapter.durationSeconds || 0)})`
                        : "Audio Missing"}
                    </span>
                  </div>
                  {!hasAudio && (
                    <Button
                      size="sm"
                      onClick={() => onRecordNow(chapter.id)}
                      className="h-8 text-xs"
                    >
                      <Mic className="w-3 h-3 mr-1" />
                      Record Now
                    </Button>
                  )}
                </div>
              </div>

              {/* Transcript status */}
              {hasAudio && (
                <div className="flex items-center justify-between pt-2 border-t border-border/30">
                  <div className="flex items-center gap-2">
                    {chapter.transcript ? (
                      <FileText className="w-4 h-4 text-primary" />
                    ) : (
                      <FileText className="w-4 h-4 text-muted-foreground/50" />
                    )}
                    <span
                      className={`text-sm font-medium ${
                        chapter.transcript ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {chapter.transcript ? "Transcript Ready" : "No Transcript"}
                    </span>
                  </div>
                </div>
              )}

              {/* AI title & summary status */}
              {chapter.transcript && (
                <div className="flex items-center justify-between pt-2 border-t border-border/30">
                  <div className="flex items-center gap-2">
                    {chapter.chapterTitle ? (
                      <Sparkles className="w-4 h-4 text-primary" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-muted-foreground/50" />
                    )}
                    <span
                      className={`text-sm font-medium ${
                        chapter.chapterTitle ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {chapter.chapterTitle ? "Title & Summary Ready" : "No AI Title/Summary"}
                    </span>
                  </div>
                </div>
              )}

              {/* QR code preview if complete */}
              {isComplete && chapter.qrCodeUrl && (
                <div className="mt-4 pt-4 border-t border-border/40 flex items-center gap-3">
                  <img
                    src={chapter.qrCodeUrl}
                    alt="QR code"
                    className="w-12 h-12 rounded border border-border bg-white p-1"
                  />
                  <span className="text-xs text-muted-foreground">
                    QR code ready for print
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}
