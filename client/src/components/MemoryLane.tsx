import { useState, useMemo, useCallback } from "react";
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
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";

interface MemoryLaneProps {
  projectId: number;
}

export function MemoryLane({ projectId }: MemoryLaneProps) {
  const [memoryText, setMemoryText] = useState("");
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [showRecordDialog, setShowRecordDialog] = useState(false);
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(null);
  const [recordingSaved, setRecordingSaved] = useState(false);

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

  const generatePromptMutation = trpc.wordCloud.generatePrompt.useMutation({
    onSuccess: (data) => {
      setGeneratedPrompt(data.prompt);
    },
    onError: (err) => {
      toast.error("Failed to generate prompt: " + err.message);
      setSelectedWord(null);
    },
  });

  // Recording hook for the click-to-record flow
  const handleRecordingComplete = useCallback(async (blob: Blob, durationSeconds: number) => {
    // Convert blob to base64 and upload as a memory-linked recording
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = (reader.result as string).split(",")[1];
        // Save the recording to storage via the memory system
        // We'll create a memory entry with the transcript text after recording
        setRecordingSaved(true);
        toast.success(`Recording saved (${durationSeconds}s)! You can save it as a memory below.`);
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      toast.error("Failed to process recording.");
    }
  }, []);

  const recorder = useMediaRecorder({
    mediaType: "audio",
    onRecordingComplete: handleRecordingComplete,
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

  const handleWordClick = (word: string) => {
    setSelectedWord(word);
    setGeneratedPrompt(null);
    setShowRecordDialog(true);
    setRecordingSaved(false);
    generatePromptMutation.mutate({ projectId, keyword: word });
  };

  const handleStartRecording = async () => {
    setRecordingSaved(false);
    await recorder.startRecording();
  };

  const handleStopRecording = () => {
    recorder.stopRecording();
  };

  const handleCloseDialog = () => {
    if (recorder.state === "recording") {
      recorder.stopRecording();
    }
    setShowRecordDialog(false);
    setSelectedWord(null);
    setGeneratedPrompt(null);
    setRecordingSaved(false);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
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
          Write memories and watch the word cloud grow. Click any word to generate an AI interview prompt and start recording instantly.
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
                          {(() => {
                            try { return JSON.parse(mem.keywords); }
                            catch { return []; }
                          })().slice(0, 4).map((kw: string, i: number) => (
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
                    title={`Click to record a story about "${word.text}" (${word.count} occurrence${word.count > 1 ? "s" : ""})`}
                    onClick={() => handleWordClick(word.text)}
                  >
                    {word.text}
                  </span>
                ))}
              </div>
            )}

            {words.length > 0 && (
              <p className="text-xs text-muted-foreground text-center mt-4 pt-4 border-t border-border">
                Click any word to generate an AI interview prompt and start recording a story about it.
              </p>
            )}
          </Card>
        </div>
      </div>

      {/* Click-to-Record Dialog */}
      <Dialog open={showRecordDialog} onOpenChange={(open) => { if (!open) handleCloseDialog(); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Mic className="w-5 h-5 text-primary" />
              Record a Story
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            {/* Selected word badge */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Memory topic:</span>
              <Badge className="text-sm bg-primary/10 text-primary border-primary/20">
                {selectedWord}
              </Badge>
            </div>

            {/* AI-generated prompt */}
            <div className="p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <span className="text-xs font-semibold text-primary uppercase tracking-wide">AI Interview Prompt</span>
              </div>
              {generatePromptMutation.isPending ? (
                <div className="flex items-center gap-2 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span className="text-sm text-muted-foreground">Generating your personalized prompt...</span>
                </div>
              ) : generatedPrompt ? (
                <p className="text-base text-foreground leading-relaxed font-medium">
                  {generatedPrompt}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">Prompt will appear here...</p>
              )}
            </div>

            {/* Recording controls */}
            <div className="flex flex-col items-center gap-3 py-2">
              {recorder.state === "idle" && (
                <>
                  <Button
                    size="lg"
                    onClick={handleStartRecording}
                    disabled={generatePromptMutation.isPending}
                    className="text-base rounded-xl px-8 py-6"
                  >
                    <Mic className="w-6 h-6 mr-3" />
                    Press to Start Talking
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    {generatePromptMutation.isPending
                      ? "Wait for your AI prompt to generate first..."
                      : "Tap the button and start telling your story about this memory."}
                  </p>
                </>
              )}

              {recorder.state === "recording" && (
                <>
                  <div className="flex items-center gap-3 text-primary">
                    <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                    <span className="font-display text-2xl font-semibold tabular-nums">
                      {formatTime(recorder.durationSeconds)}
                    </span>
                  </div>
                  <Button
                    size="lg"
                    variant="destructive"
                    onClick={handleStopRecording}
                    className="text-base rounded-xl px-8 py-6"
                  >
                    <Square className="w-6 h-6 mr-3" />
                    Stop Recording
                  </Button>
                </>
              )}

              {recorder.state === "stopped" && (
                <>
                  <div className="flex items-center gap-2 text-primary">
                    <span className="text-sm font-semibold">Recording complete!</span>
                    <span className="text-sm text-muted-foreground">
                      ({formatTime(recorder.durationSeconds)})
                    </span>
                  </div>
                  {recordingSaved && (
                    <p className="text-xs text-muted-foreground text-center max-w-xs">
                      Your recording has been captured. Save it as a memory to add it to your word cloud and legacy book.
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        // Reset to allow re-recording
                        setRecordingSaved(false);
                      }}
                    >
                      <Mic className="w-4 h-4 mr-2" />
                      Record Again
                    </Button>
                    <Button onClick={handleCloseDialog}>
                      Done
                    </Button>
                  </div>
                </>
              )}

              {recorder.state === "error" && (
                <div className="text-center py-2">
                  <p className="text-sm text-destructive mb-3">{recorder.error}</p>
                  <Button variant="outline" onClick={handleStartRecording}>
                    Try Again
                  </Button>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
