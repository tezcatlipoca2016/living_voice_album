import { useEffect, useState } from "react";
import { Camera, Loader2, MapPin, Save, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

interface StoryContextEditorProps {
  chapter: { id: number; photoCaption: string | null; storyLocation: string | null; storyYear: number | null; storyDateLabel: string | null };
  onUpdated: () => void;
}

export function StoryContextEditor({ chapter, onUpdated }: StoryContextEditorProps) {
  const [photoCaption, setPhotoCaption] = useState(chapter.photoCaption ?? "");
  const [storyLocation, setStoryLocation] = useState(chapter.storyLocation ?? "");
  const [storyYear, setStoryYear] = useState(chapter.storyYear?.toString() ?? "");
  const [storyDateLabel, setStoryDateLabel] = useState(chapter.storyDateLabel ?? "");

  useEffect(() => {
    setPhotoCaption(chapter.photoCaption ?? "");
    setStoryLocation(chapter.storyLocation ?? "");
    setStoryYear(chapter.storyYear?.toString() ?? "");
    setStoryDateLabel(chapter.storyDateLabel ?? "");
  }, [chapter]);

  const saveMutation = trpc.chapters.updateStoryMetadata.useMutation({
    onSuccess: () => { onUpdated(); toast.success("Story details saved."); },
    onError: error => toast.error(`Could not save story details: ${error.message}`),
  });

  const save = () => {
    const parsedYear = storyYear.trim() ? Number(storyYear) : null;
    if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1800 || parsedYear > 2100)) {
      toast.error("Enter a four-digit year between 1800 and 2100.");
      return;
    }
    saveMutation.mutate({
      chapterId: chapter.id,
      photoCaption: photoCaption.trim() || null,
      storyLocation: storyLocation.trim() || null,
      storyYear: parsedYear,
      storyDateLabel: storyDateLabel.trim() || null,
    });
  };

  return (
    <section className="w-full max-w-2xl pt-5 border-t border-border/40">
      <div className="flex items-center gap-2 mb-1"><Camera className="w-5 h-5 text-primary" /><h3 className="text-lg font-semibold">Add Story Details</h3></div>
      <p className="text-sm text-muted-foreground mb-4">A caption, place, and date make this memory easier to find and richer in the final book.</p>
      <div className="rounded-2xl border border-border bg-card p-4 md:p-5 space-y-4">
        <div><Label htmlFor={`caption-${chapter.id}`}>Photo caption</Label><Textarea id={`caption-${chapter.id}`} value={photoCaption} onChange={event => setPhotoCaption(event.target.value)} placeholder="Who is in this photo and what was happening?" className="mt-1 min-h-20" maxLength={1500} /></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><Label htmlFor={`place-${chapter.id}`}><MapPin className="w-3.5 h-3.5 inline mr-1" />Place</Label><Input id={`place-${chapter.id}`} value={storyLocation} onChange={event => setStoryLocation(event.target.value)} placeholder="e.g., Chicago, Illinois" className="mt-1" maxLength={255} /></div>
          <div><Label htmlFor={`year-${chapter.id}`}><CalendarDays className="w-3.5 h-3.5 inline mr-1" />Year</Label><Input id={`year-${chapter.id}`} value={storyYear} onChange={event => setStoryYear(event.target.value.replace(/[^0-9]/g, "").slice(0, 4))} inputMode="numeric" placeholder="1998" className="mt-1" /></div>
        </div>
        <div><Label htmlFor={`date-${chapter.id}`}>Date label <span className="text-muted-foreground">(optional)</span></Label><Input id={`date-${chapter.id}`} value={storyDateLabel} onChange={event => setStoryDateLabel(event.target.value)} placeholder="Summer 1998" className="mt-1" maxLength={128} /></div>
        <Button variant="outline" onClick={save} disabled={saveMutation.isPending}>{saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}Save Story Details</Button>
      </div>
    </section>
  );
}
