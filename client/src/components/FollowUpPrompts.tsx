import { useState } from "react";
import { Loader2, MessageCircleHeart, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

export function FollowUpPrompts({ chapterId }: { chapterId: number }) {
  const [questions, setQuestions] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const generateMutation = trpc.chapters.generateFollowUps.useMutation({
    onSuccess: result => { setQuestions(result.questions); setSaved([]); toast.success("Four thoughtful follow-up questions are ready."); },
    onError: error => toast.error(`Could not create follow-ups: ${error.message}`),
  });
  const createPrompt = trpc.customPrompts.create.useMutation({
    onSuccess: (prompt, variables) => { if (prompt) setSaved(current => [...current, variables.text]); toast.success("Saved to your custom prompts."); },
    onError: error => toast.error(`Could not save prompt: ${error.message}`),
  });

  return (
    <section className="w-full max-w-2xl pt-5 border-t border-border/40">
      <div className="flex items-center gap-2"><MessageCircleHeart className="w-5 h-5 text-primary" /><h3 className="text-lg font-semibold">Continue the Conversation</h3></div>
      <p className="text-sm text-muted-foreground mt-1">Use the fast <strong>gpt-5-mini</strong> story assistant to find gentle questions that build on this memory.</p>
      {questions.length === 0 ? <Button variant="outline" className="mt-4" onClick={() => generateMutation.mutate({ chapterId })} disabled={generateMutation.isPending}>{generateMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}Suggest Follow-up Questions</Button> : <div className="mt-4 space-y-2">{questions.map((question, index) => <Card key={question} className="p-3.5 flex gap-3 items-start"><span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold grid place-items-center shrink-0">{index + 1}</span><p className="text-sm flex-1 leading-5">{question}</p><Button variant="ghost" size="sm" className="shrink-0" disabled={saved.includes(question) || createPrompt.isPending} onClick={() => createPrompt.mutate({ text: question, category: "Story Follow-up" })}>{saved.includes(question) ? "Saved" : <><Plus className="w-3.5 h-3.5 mr-1" />Save</>}</Button></Card>)}<Button variant="ghost" size="sm" className="text-xs" onClick={() => generateMutation.mutate({ chapterId })} disabled={generateMutation.isPending}>{generateMutation.isPending ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1" />}Refresh suggestions</Button></div>}
    </section>
  );
}
