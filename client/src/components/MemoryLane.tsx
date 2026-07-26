import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Cloud,
  PenLine,
  Trash2,
  Loader2,
  Sparkles,
  Clock,
  Brain,
} from "lucide-react";
import { toast } from "sonner";

interface MemoryLaneProps {
  projectId: number;
}

export function MemoryLane({ projectId }: MemoryLaneProps) {
  const [memoryText, setMemoryText] = useState("");

  const wordCloudQuery = trpc.wordCloud.get.useQuery({ projectId });
  const memoriesQuery = trpc.memories.list.useQuery({ projectId });
  const createMemoryMutation = trpc.memories.create.useMutation({
    onSuccess: (data) => {
      toast.success("Memory saved! Word cloud updated.");
      setMemoryText("");
      wordCloudQuery.refetch();
      memoriesQuery.refetch();
    },
    onError: (err) => toast.error("Failed to save memory: " + err.message),
  });
  const deleteMemoryMutation = trpc.memories.delete.useMutation({
    onSuccess: () => {
      toast.success("Memory removed");
      wordCloudQuery.refetch();
      memoriesQuery.refetch();
    },
  });
  const generateMindMapFromMemoryMutation = trpc.mindMap.generateFromMemory.useMutation({
    onSuccess: (data) => {
      toast.success(`Generated ${data.nodes.length} mind map subjects from your memory!`);
    },
    onError: (err) => toast.error("Failed to generate: " + err.message),
  });

  const words = wordCloudQuery.data?.words ?? [];
  const memories = memoriesQuery.data ?? [];

  // Font size calculation based on count
  const maxCount = Math.max(...words.map(w => w.count), 1);
  const minCount = Math.min(...words.map(w => w.count), 1);
  const fontSizeFor = (count: number) => {
    if (maxCount === minCount) return 18;
    const ratio = (count - minCount) / (maxCount - minCount);
    return Math.round(12 + ratio * 36); // 12px to 48px
  };

  // Color based on count
  const colorFor = (count: number) => {
    const ratio = maxCount === minCount ? 0.5 : (count - minCount) / (maxCount - minCount);
    if (ratio > 0.66) return "text-primary";
    if (ratio > 0.33) return "text-primary/70";
    return "text-muted-foreground";
  };

  const handleSaveMemory = () => {
    if (memoryText.trim().length < 10) {
      toast.error("Please write at least a sentence (10+ characters).");
      return;
    }
    createMemoryMutation.mutate({
      projectId,
      text: memoryText.trim(),
      sourceType: "written",
    });
  };

  const handleGenerateMindMap = () => {
    if (memoryText.trim().length < 10) {
      toast.error("Write a memory first to generate mind map subjects.");
      return;
    }
    generateMindMapFromMemoryMutation.mutate({
      projectId,
      memoryText: memoryText.trim(),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <h2 className="font-display text-2xl font-semibold text-foreground flex items-center gap-2">
          <Cloud className="w-6 h-6 text-primary" />
          Memory Lane
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Write memories and watch the word cloud grow. Click words to explore stories they trigger.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Memory Writer */}
        <div className="space-y-4">
          <Card className="p-6">
            <div className="flex items-center gap-2 mb-4">
              <PenLine className="w-5 h-5 text-primary" />
              <h3 className="font-display text-lg font-semibold">Write a Memory</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Share any memory, story, or thought. AI will extract keywords to grow the word cloud and can suggest mind map subjects.
            </p>
            <Textarea
              value={memoryText}
              onChange={(e) => setMemoryText(e.target.value)}
              placeholder="I remember when Grandma would take us to the zoo every summer. She always packed sandwiches and we'd watch the elephants for hours..."
              className="min-h-[160px] text-base"
              maxLength={5000}
            />
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-muted-foreground">{memoryText.length}/5000</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateMindMap}
                  disabled={generateMindMapFromMemoryMutation.isPending || memoryText.trim().length < 10}
                >
                  {generateMindMapFromMemoryMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Brain className="w-4 h-4 mr-2" />
                  )}
                  Generate Subjects
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveMemory}
                  disabled={createMemoryMutation.isPending || memoryText.trim().length < 10}
                >
                  {createMemoryMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 mr-2" />
                  )}
                  Save Memory
                </Button>
              </div>
            </div>
          </Card>

          {/* Recent memories list */}
          <Card className="p-6">
            <h3 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary" />
              Saved Memories ({memories.length})
            </h3>
            {memories.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No memories yet. Write one above to get started.
              </p>
            ) : (
              <div className="space-y-3 max-h-[300px] overflow-y-auto">
                {memories.map((mem) => (
                  <div key={mem.id} className="group p-3 rounded-lg border border-border hover:border-primary/30 transition-all">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-foreground line-clamp-3 flex-1">{mem.text}</p>
                      <button
                        onClick={() => deleteMemoryMutation.mutate({ id: mem.id })}
                        className="p-1 rounded text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <Badge variant="outline" className="text-[10px]">{mem.sourceType}</Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(mem.createdAt).toLocaleDateString()}
                      </span>
                      {mem.keywords && (
                        <div className="flex flex-wrap gap-1">
                          {JSON.parse(mem.keywords).slice(0, 4).map((kw: string, i: number) => (
                            <span key={i} className="text-[10px] text-primary/70 bg-primary/5 px-1.5 py-0.5 rounded">
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Word Cloud */}
        <div>
          <Card className="p-6 min-h-[500px]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Cloud className="w-5 h-5 text-primary" />
                <h3 className="font-display text-lg font-semibold">Memory Word Cloud</h3>
              </div>
              {wordCloudQuery.data && (
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>{wordCloudQuery.data.totalMemories} memories</span>
                  <span>•</span>
                  <span>{wordCloudQuery.data.totalNodes} subjects</span>
                </div>
              )}
            </div>

            {wordCloudQuery.isLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : words.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Cloud className="w-12 h-12 text-primary/30 mb-3" />
                <p className="text-sm text-muted-foreground text-center max-w-xs">
                  The word cloud grows as you save memories and generate photo subjects. Words that appear more often grow larger.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 py-4">
                {words.map((word, i) => (
                  <span
                    key={i}
                    className={`font-display font-medium cursor-pointer hover:underline transition-all ${colorFor(word.count)}`}
                    style={{ fontSize: `${fontSizeFor(word.count)}px` }}
                    title={`${word.count} occurrence${word.count > 1 ? "s" : ""}`}
                    onClick={() => toast.info(`"${word.text}" appeared ${word.count} time${word.count > 1 ? "s" : ""} in your memories`)}
                  >
                    {word.text}
                  </span>
                ))}
              </div>
            )}

            {words.length > 0 && (
              <p className="text-xs text-muted-foreground text-center mt-4 pt-4 border-t border-border">
                Click any word to see its frequency. Larger words appear more often across your memories and photo subjects.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
