import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  MessageCircle,
  Mic,
  PenLine,
  Plus,
  Upload,
} from "lucide-react";
import { RecordingPortal } from "@/components/RecordingPortal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { recordingBlobToBase64 } from "@/lib/recordingUpload";
import {
  PHOTO_FILE_ACCEPT,
  PHOTO_STORY_PROMPT,
  photoStoryQuestions,
  savePhotoStory,
  savePhotoStoryText,
  validateStoryPhoto,
  type PhotoUploadAttempt,
} from "@/lib/photoStory";
import { toast } from "sonner";

type Chapter = ComponentProps<typeof RecordingPortal>["chapters"][number];
export interface PhotoStoryFlowProps {
  projectId?: number;
  chapters: Chapter[];
  loading?: boolean;
  error?: string;
  ensureProject?: () => Promise<number>;
  initialChapterId?: number;
  prompts?: Array<{ text: string; isCustom: boolean }>;
  onChaptersUpdated: () => void;
  onBusyChange: (busy: boolean) => void;
  disabled?: boolean;
  onRetry?: () => void;
}

/** Upload is the first action; no chapter or book is created just by opening this view. */
export function PhotoStoryFlow({
  projectId,
  chapters,
  loading = false,
  error,
  ensureProject,
  initialChapterId,
  prompts = [],
  onChaptersUpdated,
  onBusyChange,
  disabled = false,
  onRetry,
}: PhotoStoryFlowProps) {
  const initial = chapters.find(
    chapter => chapter.id === initialChapterId && chapter.photoUrl
  );
  const [activeChapter, setActiveChapter] = useState<Chapter | null>(
    initial ?? null
  );
  const [mode, setMode] = useState<"choose" | "speak" | "type">("choose");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingText, setSavingText] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [story, setStory] = useState(initial?.photoCaption ?? "");
  const [savedStory, setSavedStory] = useState(initial?.photoCaption ?? "");
  const [textSaved, setTextSaved] = useState(false);
  const [question, setQuestion] = useState(PHOTO_STORY_PROMPT);
  const [ownQuestion, setOwnQuestion] = useState("");
  const [extraQuestions, setExtraQuestions] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadLock = useRef(false);
  const textLock = useRef(false);
  const attemptRef = useRef<PhotoUploadAttempt>({ projectId });
  const activeRef = useRef(activeChapter);
  activeRef.current = activeChapter;
  const projectRef = useRef(projectId);
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  const updatedCallback = useRef(onChaptersUpdated);
  updatedCallback.current = onChaptersUpdated;
  const utils = trpc.useUtils();
  const createChapter = trpc.chapters.create.useMutation();
  const uploadPhoto = trpc.chapters.updatePhoto.useMutation();
  const updateMetadata = trpc.chapters.updateStoryMetadata.useMutation();
  const textDirty = story !== savedStory;
  const operationBusy = uploading || savingText || voiceBusy;
  const busy = operationBusy || pendingFile !== null || textDirty;
  const questions = photoStoryQuestions([
    ...prompts.filter(prompt => prompt.isCustom).map(prompt => prompt.text),
    ...extraQuestions,
  ]);

  useEffect(() => {
    if (projectId) projectRef.current = projectId;
  }, [projectId]);
  useEffect(() => {
    if (!pendingFile) {
      setPendingPreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPendingPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);
  useEffect(() => {
    busyCallback.current(busy);
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  useEffect(() => () => busyCallback.current(false), []);

  const refresh = async () => {
    updatedCallback.current();
    const id = projectRef.current;
    if (!id) return;
    try {
      const fresh = await utils.chapters.list.fetch({ projectId: id });
      const current = fresh.find(
        chapter => chapter.id === activeRef.current?.id
      );
      if (current) setActiveChapter(current);
    } catch {
      // The save result remains the source of truth if refreshing the gallery fails.
    }
  };
  const upload = async (file: File) => {
    if (uploadLock.current || disabled) return;
    uploadLock.current = true;
    busyCallback.current(true);
    setUploading(true);
    setUploadError(null);
    try {
      const saved = await savePhotoStory(file, attemptRef.current, {
        ensureProject: async () => {
          const id = projectRef.current ?? (await ensureProject?.());
          if (!id)
            throw new Error(
              "Please sign in and choose a family book before saving."
            );
          projectRef.current = id;
          return id;
        },
        listChapters: id => utils.chapters.list.fetch({ projectId: id }),
        createChapter: input => createChapter.mutateAsync(input),
        encode: recordingBlobToBase64,
        upload: input => uploadPhoto.mutateAsync(input),
      });
      setActiveChapter(saved);
      setPendingFile(null);
      setStory(saved.photoCaption ?? "");
      setSavedStory(saved.photoCaption ?? "");
      setTextSaved(false);
      setTextError(null);
      setQuestion(PHOTO_STORY_PROMPT);
      setMode("choose");
      toast.success("Photo saved. Now bring its story to life.");
      updatedCallback.current();
    } catch (cause) {
      setUploadError(
        cause instanceof Error ? cause.message : "Please try again."
      );
    } finally {
      uploadLock.current = false;
      setUploading(false);
    }
  };
  const selectFile = (file?: File) => {
    if (!file || busy || disabled || uploadLock.current) return;
    try {
      validateStoryPhoto(file);
    } catch (cause) {
      setUploadError(
        cause instanceof Error ? cause.message : "Please choose another photo."
      );
      return;
    }
    attemptRef.current = { projectId: projectRef.current };
    setPendingFile(file);
    void upload(file);
  };
  const saveWriting = async () => {
    if (!activeChapter || operationBusy || disabled || textLock.current) return;
    textLock.current = true;
    setSavingText(true);
    setTextError(null);
    busyCallback.current(true);
    const text = story;
    try {
      const saved = await savePhotoStoryText(activeChapter.id, text, input =>
        updateMetadata.mutateAsync(input)
      );
      setActiveChapter(saved);
      setSavedStory(text);
      setTextSaved(true);
      updatedCallback.current();
      toast.success("Your words are saved with this photo.");
    } catch (cause) {
      setTextError(
        cause instanceof Error
          ? cause.message
          : "Your words are still here. Please try again."
      );
    } finally {
      textLock.current = false;
      setSavingText(false);
    }
  };
  const openPhoto = (chapter: Chapter) => {
    if (busy || disabled) return;
    setActiveChapter(chapter);
    setStory(chapter.photoCaption ?? "");
    setSavedStory(chapter.photoCaption ?? "");
    setTextSaved(false);
    setTextError(null);
    setQuestion(PHOTO_STORY_PROMPT);
    setMode("choose");
  };
  const gallery =
    activeChapter && !chapters.some(chapter => chapter.id === activeChapter.id)
      ? [...chapters, activeChapter]
      : chapters.map(chapter =>
          chapter.id === activeChapter?.id ? activeChapter : chapter
        );

  return (
    <section
      className="mx-auto w-full max-w-5xl space-y-7"
      aria-label="Photo stories"
    >
      <header className="text-center space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">
          One photo. So many memories.
        </p>
        <h1 className="font-display text-3xl md:text-5xl font-semibold leading-tight">
          Upload a photo. Tell its story.
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          Speak or type, with a few friendly questions if you need them. A
          little memory is enough.
        </p>
      </header>

      <input
        ref={fileInput}
        type="file"
        accept={PHOTO_FILE_ACCEPT}
        aria-label="Choose a photo to document"
        className="hidden"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          selectFile(file);
        }}
      />
      {loading ? (
        <Card className="p-8 text-center" role="status">
          <Loader2 className="size-6 animate-spin mx-auto mb-3" />
          Getting your photos ready…
        </Card>
      ) : error ? (
        <Card className="p-8 text-center space-y-4">
          <p role="alert">We could not load your photos: {error}</p>
          <Button onClick={onRetry} size="lg">
            Try Again
          </Button>
        </Card>
      ) : (
        <>
          {!activeChapter && !pendingFile && (
            <Card className="rounded-3xl border-dashed border-2 border-primary/30 bg-primary/5 p-8 md:p-12 text-center space-y-5">
              <div className="mx-auto size-20 rounded-2xl bg-background flex items-center justify-center text-primary">
                <ImagePlus className="size-10" />
              </div>
              <h2 className="font-display text-2xl md:text-3xl font-semibold">
                Start with a photo you love
              </h2>
              <p className="text-base text-muted-foreground">
                An old family picture, a celebration, or an ordinary day worth
                keeping.
              </p>
              <Button
                size="lg"
                className="min-h-16 px-10 text-xl rounded-2xl"
                disabled={disabled || busy}
                onClick={() => fileInput.current?.click()}
              >
                <Upload className="size-6 mr-3" />
                Upload a Photo
              </Button>
              <p className="text-sm text-muted-foreground">
                JPG, PNG, WebP or GIF · up to 12 MB · saved privately to your
                family book
              </p>
            </Card>
          )}
          {pendingFile && (
            <Card
              className="rounded-3xl p-6 md:p-10 text-center space-y-4"
              aria-live="polite"
            >
              {pendingPreview && (
                <img
                  src={pendingPreview}
                  alt="Selected photo waiting to be saved"
                  className="max-h-64 max-w-full object-contain rounded-xl mx-auto"
                />
              )}
              {uploading ? (
                <>
                  <Loader2 className="size-10 animate-spin mx-auto text-primary" />
                  <h2 className="font-display text-2xl">Saving your photo…</h2>
                  <p>Keep this page open for a moment.</p>
                </>
              ) : (
                <>
                  <h2 className="font-display text-2xl">
                    Your photo has not saved yet
                  </h2>
                  <p role="alert" className="text-destructive">
                    {uploadError}
                  </p>
                  <p className="text-muted-foreground">
                    {pendingFile.name} is still selected in this tab. Retrying
                    will use the same story entry.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button
                      size="lg"
                      disabled={disabled}
                      onClick={() => void upload(pendingFile)}
                    >
                      Retry photo upload
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      disabled={disabled}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Stop trying to upload this photo? Your original file stays on your device."
                          )
                        ) {
                          setPendingFile(null);
                          setUploadError(null);
                          attemptRef.current = {
                            projectId: projectRef.current,
                          };
                        }
                      }}
                    >
                      Cancel upload
                    </Button>
                  </div>
                </>
              )}
            </Card>
          )}
          {!pendingFile && uploadError && (
            <p role="alert" className="text-center text-destructive">
              {uploadError}
            </p>
          )}

          {activeChapter && !pendingFile && (
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start">
              <Card className="p-4 rounded-3xl md:sticky md:top-6 space-y-4 overflow-hidden">
                <img
                  src={activeChapter.photoUrl!}
                  alt={
                    activeChapter.photoCaption ||
                    "Your family photo, ready for its story"
                  }
                  className="w-full max-h-[65vh] object-contain rounded-2xl bg-secondary/30"
                />
                <p
                  className="flex gap-2 items-center justify-center text-primary font-semibold"
                  role="status"
                >
                  <CheckCircle2 className="size-5 shrink-0" />
                  Photo saved to your book
                </p>
                <p className="text-sm text-muted-foreground text-center">
                  Your voice and words stay together with this photo.
                </p>
                <Button
                  className="w-full min-h-12 text-base"
                  variant="outline"
                  disabled={busy || disabled}
                  onClick={() => {
                    setActiveChapter(null);
                    setMode("choose");
                    fileInput.current?.click();
                  }}
                >
                  <Plus className="size-5 mr-2" />
                  Upload another photo
                </Button>
              </Card>
              <div className="space-y-5">
                <Card className="rounded-3xl p-5 md:p-7 space-y-5">
                  <h2 className="font-display text-2xl font-semibold">
                    What do you remember?
                  </h2>
                  <div
                    className="grid grid-cols-2 gap-3"
                    aria-label="Choose how to tell this photo's story"
                  >
                    <Button
                      size="lg"
                      variant={mode === "speak" ? "default" : "outline"}
                      className="h-auto min-h-24 flex-col gap-2 text-lg whitespace-normal"
                      aria-pressed={mode === "speak"}
                      disabled={operationBusy || disabled}
                      onClick={() => setMode("speak")}
                    >
                      <Mic className="size-7" />
                      Speak about it
                    </Button>
                    <Button
                      size="lg"
                      variant={mode === "type" ? "default" : "outline"}
                      className="h-auto min-h-24 flex-col gap-2 text-lg whitespace-normal"
                      aria-pressed={mode === "type"}
                      disabled={operationBusy || disabled}
                      onClick={() => setMode("type")}
                    >
                      <PenLine className="size-7" />
                      Type its story
                    </Button>
                  </div>
                  {mode === "choose" && (
                    <p className="text-base text-muted-foreground">
                      Pick whichever feels easiest. You can do both, or come
                      back later.
                    </p>
                  )}
                  {mode === "type" && (
                    <div className="space-y-3">
                      <Label
                        htmlFor="photo-written-story"
                        className="text-base"
                      >
                        The story behind this photo
                      </Label>
                      <Textarea
                        id="photo-written-story"
                        value={story}
                        maxLength={1500}
                        disabled={savingText || disabled}
                        placeholder="Tell us about this moment. A name, a little detail, or a whole memory…"
                        className="min-h-52 text-lg leading-relaxed"
                        onChange={event => {
                          setStory(event.target.value);
                          setTextSaved(false);
                          setTextError(null);
                        }}
                      />
                      <p className="text-sm text-muted-foreground">
                        {story.length.toLocaleString()} / 1,500 characters ·
                        included with your photo in the book
                      </p>
                      <Button
                        size="lg"
                        className="w-full min-h-14 text-lg"
                        disabled={savingText || disabled || !textDirty}
                        onClick={() => void saveWriting()}
                      >
                        {savingText ? (
                          <>
                            <Loader2 className="size-5 mr-2 animate-spin" />
                            Saving your words…
                          </>
                        ) : (
                          "Save story with photo"
                        )}
                      </Button>
                      {textError && (
                        <p role="alert" className="text-destructive">
                          Not saved: {textError} Your words are still here.
                        </p>
                      )}
                      {textSaved && !textDirty && (
                        <p role="status" className="text-primary font-semibold">
                          Your story is saved with this photo.
                        </p>
                      )}
                      {textDirty && (
                        <div className="space-y-2">
                          <p className="text-sm text-muted-foreground">
                            Unsaved words — save them before leaving this photo.
                          </p>
                          <Button
                            variant="ghost"
                            disabled={operationBusy || disabled}
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Discard your unsaved changes to this photo's written story?"
                                )
                              ) {
                                setStory(savedStory);
                                setTextError(null);
                              }
                            }}
                          >
                            Discard written changes
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  {mode === "speak" && (
                    <div className="space-y-3">
                      <p className="text-base text-muted-foreground">
                        Your photo stays right here. Talk naturally; nothing
                        records until you press the button.
                      </p>
                      <RecordingPortal
                        key={activeChapter.id}
                        projectId={projectRef.current ?? projectId!}
                        chapters={[{ ...activeChapter, promptText: question }]}
                        initialChapterId={activeChapter.id}
                        simplified
                        photoStory
                        disabled={disabled}
                        onBusyChange={setVoiceBusy}
                        onChaptersUpdated={() => void refresh()}
                      />
                    </div>
                  )}
                  {textDirty && mode !== "type" && (
                    <p role="status" className="text-sm text-muted-foreground">
                      You also have unsaved writing. Choose Type its story to
                      save it.
                    </p>
                  )}
                </Card>
                <Card className="rounded-3xl p-5 md:p-7 space-y-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <MessageCircle className="size-5 text-primary" />A question
                    to get you talking
                  </h3>
                  <p
                    className="font-display text-2xl leading-snug"
                    aria-live="polite"
                  >
                    {question}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    No right answers. Pick a question, ask someone beside you,
                    or simply tell your own story.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {questions.map(text => (
                      <Button
                        key={text}
                        variant={text === question ? "secondary" : "outline"}
                        className="h-auto min-h-12 py-3 px-4 whitespace-normal text-left justify-start text-base"
                        disabled={operationBusy || disabled}
                        aria-pressed={text === question}
                        onClick={() => setQuestion(text)}
                      >
                        {text}
                      </Button>
                    ))}
                  </div>
                  <Button
                    variant="secondary"
                    className="w-full min-h-12 text-base whitespace-normal"
                    disabled={operationBusy || disabled}
                    onClick={() => {
                      const next = [story.trimEnd(), `${question}\n`]
                        .filter(Boolean)
                        .join("\n\n");
                      if (next.length > 1500) {
                        toast.info(
                          "Save this story first, or shorten it to make room for another question."
                        );
                        return;
                      }
                      setStory(next);
                      setTextSaved(false);
                      setMode("type");
                    }}
                  >
                    Answer this question in writing
                  </Button>
                  <form
                    className="space-y-2 border-t pt-4"
                    onSubmit={event => {
                      event.preventDefault();
                      const text = ownQuestion.trim();
                      if (!text || operationBusy || disabled) return;
                      setExtraQuestions(current => [...current, text]);
                      setQuestion(text);
                      setOwnQuestion("");
                    }}
                  >
                    <Label htmlFor="photo-own-question" className="text-base">
                      Or ask your own question
                    </Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        id="photo-own-question"
                        value={ownQuestion}
                        maxLength={300}
                        className="min-h-12 text-base"
                        placeholder="What would you love to know?"
                        disabled={operationBusy || disabled}
                        onChange={event => setOwnQuestion(event.target.value)}
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        className="min-h-12"
                        disabled={
                          !ownQuestion.trim() || operationBusy || disabled
                        }
                      >
                        Use question
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            </div>
          )}
          {gallery.some(chapter => chapter.photoUrl) && (
            <div className="space-y-4 pt-3">
              <h2 className="font-display text-2xl font-semibold">
                Your photo memories
              </h2>
              <p className="text-base text-muted-foreground">
                Choose a photo to add more of its story.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {gallery
                  .filter(chapter => chapter.photoUrl)
                  .map(chapter => (
                    <button
                      key={chapter.id}
                      type="button"
                      disabled={busy || disabled}
                      onClick={() => openPhoto(chapter)}
                      className={`rounded-2xl border-2 p-2 text-left space-y-2 bg-card transition-colors hover:border-primary disabled:opacity-50 ${activeChapter?.id === chapter.id ? "border-primary" : "border-border"}`}
                      aria-label={`Open photo story ${chapter.slotNumber}`}
                    >
                      <img
                        src={chapter.photoUrl!}
                        alt={
                          chapter.photoCaption ||
                          `Family photo ${chapter.slotNumber}`
                        }
                        className="aspect-square w-full rounded-xl object-cover"
                        loading="lazy"
                      />
                      <span className="block text-sm px-1 pb-1">
                        {chapter.mediaUrl || chapter.photoCaption
                          ? "A memory to keep"
                          : "Add its story"}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </>
      )}
      <p className="text-center text-sm text-muted-foreground flex justify-center items-center gap-2">
        <Camera className="size-4 shrink-0" />
        Every photo is a little piece of your family story.
      </p>
    </section>
  );
}
