import { useRef, useState, type ComponentProps } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Loader2,
  Mic,
} from "lucide-react";
import { RecordingPortal } from "@/components/RecordingPortal";
import { BookFlipbookPreview } from "@/components/BookFlipbookPreview";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import {
  FAMILY_QUESTIONS,
  prepareFamilyChapter,
  type FamilyAction,
} from "@/lib/familyMode";
import { toast } from "sonner";

type Chapter = ComponentProps<typeof RecordingPortal>["chapters"][number];
type Project = ComponentProps<typeof BookFlipbookPreview>["project"];

interface FamilyRecordingModeProps {
  project: Project;
  chapters: Chapter[];
  loading: boolean;
  error?: string;
  initialChapterId?: number;
  prompts: Array<{ text: string; isCustom: boolean }>;
  onChaptersUpdated: () => void;
  onBusyChange: (busy: boolean) => void;
  onRetry: () => void;
  disabled?: boolean;
}

/** No chapter is created on render or when merely browsing questions. */
export function FamilyRecordingMode({
  project,
  chapters,
  loading,
  error,
  initialChapterId,
  prompts,
  onChaptersUpdated,
  onBusyChange,
  onRetry,
  disabled = false,
}: FamilyRecordingModeProps) {
  const initialChapter = chapters.find(
    chapter => chapter.id === initialChapterId
  );
  const [screen, setScreen] = useState<
    "choices" | "question" | "photo" | "capture" | "read"
  >(initialChapter ? "capture" : "choices");
  const [action, setAction] = useState<FamilyAction>("story");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [question, setQuestion] = useState(FAMILY_QUESTIONS[0]);
  const [showQuestions, setShowQuestions] = useState(false);
  const [chapterId, setChapterId] = useState<number | undefined>(
    initialChapter?.id
  );
  const [photoChapterId, setPhotoChapterId] = useState<number | undefined>(
    chapters.find(chapter => !chapter.photoUrl)?.id ?? chapters[0]?.id
  );
  const [preparedChapter, setPreparedChapter] = useState<Chapter | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const prepareLock = useRef(false);
  const utils = trpc.useUtils();
  const createChapter = trpc.chapters.create.useMutation();
  const allQuestions = Array.from(
    new Set([...FAMILY_QUESTIONS, ...prompts.map(prompt => prompt.text)])
  );
  const portalChapters =
    preparedChapter &&
    !chapters.some(chapter => chapter.id === preparedChapter.id)
      ? [...chapters, preparedChapter]
      : chapters;

  const handleBusyChange = (value: boolean) => {
    busyRef.current = value;
    setBusy(value);
    onBusyChange(value);
  };
  const goBack = () => {
    if (disabled || busyRef.current || prepareLock.current) return;
    setScreen("choices");
    setPrepareError(null);
  };
  const choose = (next: FamilyAction) => {
    if (disabled || busyRef.current || prepareLock.current) return;
    setAction(next);
    setPrepareError(null);
    if (next === "read") setScreen("read");
    else if (next === "photo" && chapters.length) setScreen("photo");
    else setScreen("question");
  };
  const prepare = async () => {
    if (
      disabled ||
      prepareLock.current ||
      busyRef.current ||
      !question.trim() ||
      action === "read"
    )
      return;
    prepareLock.current = true;
    setPreparing(true);
    handleBusyChange(true);
    setPrepareError(null);
    try {
      const prepared = await prepareFamilyChapter(
        { projectId: project.id, promptText: question, action },
        {
          listChapters: () =>
            utils.chapters.list.fetch({ projectId: project.id }),
          createChapter: input => createChapter.mutateAsync(input),
        }
      );
      utils.chapters.list.setData(
        { projectId: project.id },
        prepared.chapters as NonNullable<
          ReturnType<typeof utils.chapters.list.getData>
        >
      );
      setPreparedChapter(prepared.chapter as Chapter);
      setChapterId(prepared.chapter.id);
      setScreen("capture");
      onChaptersUpdated();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Please try again.";
      setPrepareError(message);
      toast.error("Could not prepare this story: " + message);
    } finally {
      prepareLock.current = false;
      setPreparing(false);
      handleBusyChange(false);
    }
  };

  if (loading)
    return (
      <Card className="p-8 text-center" role="status">
        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3" />
        Loading your family's stories…
      </Card>
    );
  if (error)
    return (
      <Card className="p-8 text-center space-y-4">
        <p role="alert">Could not load your stories: {error}</p>
        <Button size="lg" onClick={onRetry}>
          Try Again
        </Button>
      </Card>
    );

  return (
    <section
      className="w-full max-w-5xl mx-auto space-y-6"
      aria-label="Family Recording Mode"
    >
      {screen !== "choices" && (
        <Button
          variant="outline"
          size="lg"
          className="min-h-12 text-base"
          disabled={busy || preparing}
          onClick={goBack}
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          Family choices
        </Button>
      )}
      {screen === "choices" && (
        <>
          <div className="text-center space-y-2">
            <h2 className="font-display text-3xl md:text-4xl font-semibold">
              What would you like to do?
            </h2>
            <p className="text-lg text-muted-foreground">
              One small memory at a time. There is no rush.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                {
                  action: "story",
                  title: "Tell a Story",
                  description: "One question. Your voice. A memory to keep.",
                  Icon: Mic,
                },
                {
                  action: "photo",
                  title: "Add a Photo",
                  description: "Bring a family moment into your book.",
                  Icon: Camera,
                },
                {
                  action: "read",
                  title: "Read Our Book",
                  description: "Turn the pages of the book you are making.",
                  Icon: BookOpen,
                },
              ] as const
            ).map(choice => (
              <Button
                key={choice.action}
                variant="outline"
                className="h-auto min-h-48 p-6 rounded-3xl flex flex-col gap-4 whitespace-normal text-center border-2 hover:border-primary"
                onClick={() => choose(choice.action)}
              >
                <choice.Icon
                  className="size-10 text-primary"
                  aria-hidden="true"
                />
                <span className="font-display text-2xl font-semibold">
                  {choice.title}
                </span>
                <span className="text-base leading-relaxed font-normal text-muted-foreground">
                  {choice.description}
                </span>
              </Button>
            ))}
          </div>
        </>
      )}
      {screen === "question" && (
        <Card className="p-6 md:p-10 space-y-6 max-w-2xl mx-auto text-center rounded-3xl">
          <p className="text-base font-semibold text-primary">
            {action === "photo"
              ? "A question for your photo story"
              : "Today's question"}
          </p>
          <h2 className="font-display text-3xl md:text-4xl leading-tight">
            {question || "What would you like to remember?"}
          </h2>
          <p className="text-base text-muted-foreground">
            {action === "photo"
              ? "We will add your photo to this story. You can tell its story later."
              : "Choose this question, then start talking whenever you are ready. Nothing records yet."}
          </p>
          <Button
            size="lg"
            className="w-full min-h-14 text-lg whitespace-normal"
            disabled={preparing || !question.trim()}
            onClick={() => void prepare()}
          >
            {preparing ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Getting ready…
              </>
            ) : (
              <>
                {action === "photo"
                  ? "Use this question & add photo"
                  : "Use this question"}
                <ArrowRight className="w-5 h-5 ml-2" />
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="w-full min-h-12 text-base"
            disabled={preparing}
            onClick={() => {
              const next = (questionIndex + 1) % allQuestions.length;
              setQuestionIndex(next);
              setQuestion(allQuestions[next]);
            }}
          >
            Try a different question
          </Button>
          <Button
            variant="ghost"
            size="lg"
            className="min-h-12 text-base"
            disabled={preparing}
            aria-expanded={showQuestions}
            aria-controls="family-question-options"
            onClick={() => setShowQuestions(!showQuestions)}
          >
            More options
          </Button>
          {showQuestions && (
            <div
              id="family-question-options"
              className="text-left space-y-4 border-t pt-4"
            >
              <div className="space-y-2">
                <Label htmlFor="family-suggested-question">
                  Choose a family or custom question
                </Label>
                <select
                  id="family-suggested-question"
                  className="w-full min-h-12 rounded-xl border bg-background p-3 text-base"
                  value={allQuestions.includes(question) ? question : ""}
                  disabled={preparing}
                  onChange={event => setQuestion(event.target.value)}
                >
                  <option value="" disabled>
                    Your own question
                  </option>
                  {allQuestions.map(text => (
                    <option key={text} value={text}>
                      {text}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="family-own-question">
                  Or write your own question
                </Label>
                <Textarea
                  id="family-own-question"
                  className="min-h-28 text-base"
                  value={question}
                  maxLength={2000}
                  disabled={preparing}
                  onChange={event => setQuestion(event.target.value)}
                />
              </div>
            </div>
          )}
          {prepareError && (
            <p role="alert" className="text-destructive">
              {prepareError} Your question is still here.
            </p>
          )}
        </Card>
      )}
      {screen === "photo" && (
        <Card className="p-6 md:p-10 space-y-6 max-w-2xl mx-auto rounded-3xl">
          <h2 className="font-display text-3xl font-semibold">
            Which story is this photo for?
          </h2>
          <div className="space-y-2">
            <Label htmlFor="family-photo-story">Story in your book</Label>
            <select
              id="family-photo-story"
              className="w-full min-h-14 border rounded-xl bg-background p-3 text-base"
              value={photoChapterId ?? chapters[0]?.id}
              onChange={event => setPhotoChapterId(Number(event.target.value))}
            >
              {chapters.map(chapter => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.promptText}
                  {chapter.photoUrl ? " (has a photo)" : ""}
                </option>
              ))}
            </select>
          </div>
          <Button
            size="lg"
            className="w-full min-h-14 text-lg"
            onClick={() => {
              setChapterId(photoChapterId ?? chapters[0]?.id);
              setScreen("capture");
            }}
          >
            Add photo to this story
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="w-full min-h-12 text-base"
            onClick={() => setScreen("question")}
          >
            Start a new photo story instead
          </Button>
        </Card>
      )}
      {screen === "capture" && (
        <RecordingPortal
          projectId={project.id}
          chapters={portalChapters}
          initialChapterId={chapterId}
          initialAction={action === "photo" ? "photo" : "record"}
          simplified
          disabled={disabled}
          onChaptersUpdated={onChaptersUpdated}
          onBusyChange={handleBusyChange}
        />
      )}
      {screen === "read" && (
        <div className="space-y-4">
          <h2 className="font-display text-3xl font-semibold">Read Our Book</h2>
          {chapters.length === 0 && (
            <Card className="p-6 text-center space-y-3">
              <p className="text-lg">
                Your book is waiting for its first memory.
              </p>
              <p className="text-muted-foreground">
                You can preview the cover below, or tell your first story.
              </p>
              <Button
                size="lg"
                className="min-h-12 text-base"
                onClick={() => choose("story")}
              >
                Tell a Story
              </Button>
            </Card>
          )}
          <BookFlipbookPreview project={project} chapters={chapters} />
        </div>
      )}
    </section>
  );
}
