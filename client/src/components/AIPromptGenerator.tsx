import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sparkles,
  Loader2,
  Plus,
  Check,
  Wand2,
  Lightbulb,
} from "lucide-react";
import { toast } from "sonner";

interface GeneratedQuestion {
  text: string;
  category: string;
}

export function AIPromptGenerator() {
  const [description, setDescription] = useState("");
  const [generatedQuestions, setGeneratedQuestions] = useState<GeneratedQuestion[]>([]);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());

  const generateMutation = trpc.customPrompts.generate.useMutation({
    onSuccess: (data) => {
      const questions = data.questions ?? [];
      if (questions.length === 0) {
        toast.error("No questions were generated. Please try a more detailed description.");
        return;
      }
      setGeneratedQuestions(questions);
      setSavedIds(new Set());
      toast.success(`Generated ${questions.length} personalized questions!`);
    },
    onError: (err) => {
      toast.error("Generation failed: " + err.message);
    },
  });

  const createPromptMutation = trpc.customPrompts.create.useMutation({
    onSuccess: () => {
      // Refetch handled by parent
    },
    onError: (err) => {
      toast.error("Failed to save prompt: " + err.message);
    },
  });

  const customPromptsQuery = trpc.customPrompts.list.useQuery();

  const handleGenerate = () => {
    if (description.trim().length < 10) {
      toast.error("Please provide at least a sentence describing your loved one.");
      return;
    }
    generateMutation.mutate({ description: description.trim() });
  };

  const handleSaveOne = (question: GeneratedQuestion, index: number) => {
    createPromptMutation.mutate(
      { text: question.text, category: question.category },
      {
        onSuccess: () => {
          setSavedIds(prev => { const s = new Set(prev); s.add(index); return s; });
          customPromptsQuery.refetch();
          toast.success("Saved to your custom prompts!");
        },
        onError: (err) => {
          toast.error("Failed to save: " + err.message);
        },
      },
    );
  };

  const handleSaveAll = () => {
    const unsaved = generatedQuestions
      .map((q, i) => ({ q, i }))
      .filter(({ i }) => !savedIds.has(i));

    if (unsaved.length === 0) {
      toast.info("All questions have already been saved.");
      return;
    }

    let saved = 0;
    unsaved.forEach(({ q, i }) => {
      createPromptMutation.mutate(
        { text: q.text, category: q.category },
        {
          onSuccess: () => {
            saved++;
            setSavedIds(prev => { const s = new Set(prev); s.add(i); return s; });
            if (saved === unsaved.length) {
              customPromptsQuery.refetch();
              toast.success(`Saved all ${unsaved.length} questions to your custom prompts!`);
            }
          },
        },
      );
    });
  };

  const exampleDescriptions = [
    "My grandmother grew up in rural Italy, moved to America in 1955, and worked as a seamstress in New York for 40 years.",
    "My grandfather served in the Navy during WWII, came home to start a small hardware store, and has 7 grandchildren.",
    "My mother was a schoolteacher who loved gardening, raised three kids alone after my father passed, and never missed a Sunday church service.",
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/8 border border-primary/12">
          <Wand2 className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h2 className="font-display text-xl font-semibold text-foreground">
            AI Prompt Generator
          </h2>
          <p className="text-sm text-muted-foreground">
            Describe your loved one's life and let AI suggest personalized interview questions.
          </p>
        </div>
      </div>

      {/* Input card */}
      <div className="rounded-2xl border-2 border-border bg-card p-6 md:p-8 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="life-description" className="text-sm font-semibold">
            Tell us about your family member
          </Label>
          <Textarea
            id="life-description"
            placeholder="Describe their background, career, hobbies, where they grew up, important life events, family dynamics, or anything that makes their story unique..."
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={4}
            className="text-base"
          />
        </div>

        {/* Example chips */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Try an example
          </span>
          <div className="flex flex-wrap gap-2">
            {exampleDescriptions.map((ex, i) => (
              <button
                key={i}
                onClick={() => setDescription(ex)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-secondary/60 border border-border hover:border-primary/30 hover:bg-primary/5 transition-all text-muted-foreground hover:text-foreground"
              >
                <Lightbulb className="w-3 h-3" />
                Example {i + 1}
              </button>
            ))}
          </div>
        </div>

        <Button
          onClick={handleGenerate}
          disabled={generateMutation.isPending || description.trim().length < 10}
          className="self-start rounded-xl"
          size="lg"
        >
          {generateMutation.isPending ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Generating Questions...
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5 mr-2" />
              Generate Personalized Questions
            </>
          )}
        </Button>
      </div>

      {/* Generated questions */}
      {generatedQuestions.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h3 className="font-display text-lg font-semibold text-foreground">
              Suggested Questions
            </h3>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveAll}
              disabled={createPromptMutation.isPending}
              className="rounded-xl"
            >
              <Plus className="w-4 h-4 mr-2" />
              Save All to Custom Prompts
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {generatedQuestions.map((q, i) => {
              const isSaved = savedIds.has(i);
              return (
                <div
                  key={i}
                  className={`rounded-2xl border-2 p-5 flex flex-col gap-3 transition-all ${
                    isSaved
                      ? "border-primary/20 bg-primary/5"
                      : "border-border/50 bg-card/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-foreground leading-relaxed flex-1">
                      "{q.text}"
                    </p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary/70 bg-primary/8 px-2.5 py-1 rounded-full">
                      {q.category}
                    </span>
                    <button
                      onClick={() => handleSaveOne(q, i)}
                      disabled={isSaved || createPromptMutation.isPending}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        isSaved
                          ? "bg-primary/10 text-primary cursor-default"
                          : "bg-secondary hover:bg-primary/8 text-foreground hover:text-primary"
                      }`}
                    >
                      {isSaved ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Saved
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Save
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
