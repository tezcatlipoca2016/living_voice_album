import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Plus,
  Pencil,
  Trash2,
  MessageCircle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

interface CustomPrompt {
  id: number;
  userId: number;
  text: string;
  category: string | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export function CustomPromptManager() {
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<CustomPrompt | null>(null);
  const [newPromptText, setNewPromptText] = useState("");
  const [newPromptCategory, setNewPromptCategory] = useState("");
  const [editPromptText, setEditPromptText] = useState("");
  const [editPromptCategory, setEditPromptCategory] = useState("");

  const customPromptsQuery = trpc.customPrompts.list.useQuery();
  const createMutation = trpc.customPrompts.create.useMutation({
    onSuccess: () => {
      toast.success("Custom prompt added!");
      setShowAdd(false);
      setNewPromptText("");
      setNewPromptCategory("");
      customPromptsQuery.refetch();
    },
    onError: (err) => toast.error("Failed to add prompt: " + err.message),
  });
  const updateMutation = trpc.customPrompts.update.useMutation({
    onSuccess: () => {
      toast.success("Prompt updated!");
      setShowEdit(false);
      setEditingPrompt(null);
      customPromptsQuery.refetch();
    },
    onError: (err) => toast.error("Failed to update: " + err.message),
  });
  const deleteMutation = trpc.customPrompts.delete.useMutation({
    onSuccess: () => {
      toast.success("Prompt deleted.");
      customPromptsQuery.refetch();
    },
    onError: (err) => toast.error("Failed to delete: " + err.message),
  });

  const customPrompts = customPromptsQuery.data ?? [];

  const handleAdd = () => {
    if (!newPromptText.trim()) {
      toast.error("Please enter a prompt question.");
      return;
    }
    createMutation.mutate({
      text: newPromptText.trim(),
      category: newPromptCategory.trim() || undefined,
    });
  };

  const handleEdit = (prompt: CustomPrompt) => {
    setEditingPrompt(prompt);
    setEditPromptText(prompt.text);
    setEditPromptCategory(prompt.category || "");
    setShowEdit(true);
  };

  const handleUpdate = () => {
    if (!editingPrompt || !editPromptText.trim()) return;
    updateMutation.mutate({
      id: editingPrompt.id,
      text: editPromptText.trim(),
      category: editPromptCategory.trim() || undefined,
    });
  };

  const handleDelete = (id: number) => {
    deleteMutation.mutate({ id });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/8 border border-primary/12">
            <MessageCircle className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-foreground">
              Custom Interview Prompts
            </h2>
            <p className="text-sm text-muted-foreground">
              Create your own questions tailored to your loved one's unique life story.
            </p>
          </div>
        </div>
        <Dialog open={showAdd} onOpenChange={setShowAdd}>
          <DialogTrigger asChild>
            <Button className="rounded-xl">
              <Plus className="w-4 h-4 mr-2" />
              Add Custom Prompt
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">
                Add a Custom Prompt
              </DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-4 py-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="prompt-text" className="text-sm font-semibold">
                  Your Question
                </Label>
                <Textarea
                  id="prompt-text"
                  placeholder="e.g., What was it like growing up on the farm in Oklahoma?"
                  value={newPromptText}
                  onChange={e => setNewPromptText(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="prompt-category" className="text-sm font-semibold">
                  Category (optional)
                </Label>
                <Input
                  id="prompt-category"
                  placeholder="e.g., Childhood, Career, Family"
                  value={newPromptCategory}
                  onChange={e => setNewPromptCategory(e.target.value)}
                />
              </div>
              <Button
                onClick={handleAdd}
                disabled={createMutation.isPending}
                className="mt-2"
              >
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Adding...
                  </>
                ) : (
                  "Add Prompt"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Custom prompts list */}
      {customPrompts.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-border/50 p-8 text-center">
          <Sparkles className="w-8 h-8 text-primary/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            No custom prompts yet. Add your own interview questions to personalize
            the recording experience for your family member.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {customPrompts.map(prompt => (
            <div
              key={prompt.id}
              className="rounded-2xl border border-border/50 bg-card/50 p-5 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-foreground leading-relaxed flex-1">
                  "{prompt.text}"
                </p>
              </div>
              <div className="flex items-center justify-between">
                {prompt.category && (
                  <span className="text-xs font-semibold uppercase tracking-wider text-primary/70 bg-primary/8 px-2.5 py-1 rounded-full">
                    {prompt.category}
                  </span>
                )}
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    onClick={() => handleEdit(prompt)}
                    className="flex items-center justify-center w-8 h-8 rounded-lg hover:bg-secondary transition-all text-muted-foreground hover:text-foreground"
                    aria-label="Edit prompt"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(prompt.id)}
                    disabled={deleteMutation.isPending}
                    className="flex items-center justify-center w-8 h-8 rounded-lg hover:bg-destructive/10 transition-all text-muted-foreground hover:text-destructive"
                    aria-label="Delete prompt"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Edit Custom Prompt
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-prompt-text" className="text-sm font-semibold">
                Your Question
              </Label>
              <Textarea
                id="edit-prompt-text"
                value={editPromptText}
                onChange={e => setEditPromptText(e.target.value)}
                rows={3}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-prompt-category" className="text-sm font-semibold">
                Category (optional)
              </Label>
              <Input
                id="edit-prompt-category"
                value={editPromptCategory}
                onChange={e => setEditPromptCategory(e.target.value)}
              />
            </div>
            <Button
              onClick={handleUpdate}
              disabled={updateMutation.isPending}
              className="mt-2"
            >
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
