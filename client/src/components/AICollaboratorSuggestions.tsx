import { useState } from "react";
import { Loader2, Sparkles, UserPlus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

type SuggestedRole = "viewer" | "contributor" | "editor";
type InviteSuggestion = { name: string; relationshipHint: string; reason: string; suggestedRole: SuggestedRole };

export function AICollaboratorSuggestions({ projectId, onAdd }: { projectId: number; onAdd: (name: string, role: SuggestedRole) => void }) {
  const [suggestions, setSuggestions] = useState<InviteSuggestion[]>([]);
  const [accepted, setAccepted] = useState<string[]>([]);
  const suggestMutation = trpc.collaborators.suggestFromStories.useMutation({
    onSuccess: result => {
      setSuggestions(result.suggestions);
      setAccepted([]);
      toast.success(result.suggestions.length ? "Invite suggestions are ready." : "No new named family members were found in the saved transcripts.");
    },
    onError: error => toast.error(`Could not create invite suggestions: ${error.message}`),
  });

  return (
    <Card className="p-6 border-primary/20 bg-primary/[0.025]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Sparkles className="w-5 h-5" /></div>
          <div><h3 className="font-display text-xl font-semibold">AI Invite Suggestions</h3><p className="text-sm text-muted-foreground mt-1 max-w-2xl">The <strong>gpt-5-mini</strong> story assistant reviews only saved transcripts and suggests people who are explicitly named. It never guesses contact details or relationships.</p></div>
        </div>
        <Button variant="outline" onClick={() => suggestMutation.mutate({ projectId })} disabled={suggestMutation.isPending}>{suggestMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}Find People in Stories</Button>
      </div>
      {suggestions.length > 0 && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 mt-5">{suggestions.map(suggestion => <div key={suggestion.name} className="rounded-xl bg-background border border-border p-4"><div className="flex gap-2 items-start justify-between"><div><p className="font-medium text-sm">{suggestion.name}</p><p className="text-xs text-muted-foreground mt-0.5">{suggestion.relationshipHint}</p></div><Badge variant="outline" className="capitalize text-[10px]">{suggestion.suggestedRole}</Badge></div><p className="text-xs text-muted-foreground leading-5 mt-3">{suggestion.reason}</p><Button size="sm" className="mt-4 w-full" variant={accepted.includes(suggestion.name) ? "outline" : "default"} disabled={accepted.includes(suggestion.name)} onClick={() => { onAdd(suggestion.name, suggestion.suggestedRole); setAccepted(current => [...current, suggestion.name]); }}>{accepted.includes(suggestion.name) ? "Added to Contributors" : <><UserPlus className="w-3.5 h-3.5 mr-1.5" />Add as Contributor</>}</Button></div>)}</div>}
      {!suggestions.length && !suggestMutation.isPending && <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><UsersRound className="w-4 h-4" />Save a few transcribed stories, then discover family members worth inviting.</div>}
    </Card>
  );
}
