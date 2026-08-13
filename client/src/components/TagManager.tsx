import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Filter, Image, Loader2, Mic, Plus, Tags, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";

type TaggableChapter = {
  id: number;
  slotNumber: number;
  promptText: string;
  photoUrl: string | null;
  mediaUrl: string | null;
  mediaType: "audio" | "video" | null;
  chapterTitle: string | null;
  chapterSummary: string | null;
};

interface TagManagerProps {
  projectId: number;
  chapters: TaggableChapter[];
}

const COLORS = ["#8b2727", "#9a6d28", "#316c66", "#4c4d88", "#7f4e6c", "#5f6d34"];

export function TagManager({ projectId, chapters }: TagManagerProps) {
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [selectedMemberId, setSelectedMemberId] = useState("all");
  const [drafts, setDrafts] = useState<Record<number, { personId: string; assetType: "photo" | "media" | "both" }>>({});
  const utils = trpc.useUtils();
  const membersQuery = trpc.familyMembers.list.useQuery({ projectId });
  const tagsQuery = trpc.chapterTags.list.useQuery({ projectId });
  const members = membersQuery.data ?? [];
  const tags = tagsQuery.data ?? [];

  const refresh = () => {
    utils.familyMembers.list.invalidate({ projectId });
    utils.chapterTags.list.invalidate({ projectId });
  };
  const createMember = trpc.familyMembers.create.useMutation({
    onSuccess: () => { setName(""); setRelationship(""); refresh(); toast.success("Family member added."); },
    onError: error => toast.error(`Could not add family member: ${error.message}`),
  });
  const deleteMember = trpc.familyMembers.delete.useMutation({
    onSuccess: () => { refresh(); toast.success("Family member removed along with their tags."); },
    onError: error => toast.error(`Could not remove family member: ${error.message}`),
  });
  const createTag = trpc.chapterTags.create.useMutation({
    onSuccess: () => { refresh(); toast.success("Memory tagged."); },
    onError: error => toast.error(`Could not tag this memory: ${error.message}`),
  });
  const deleteTag = trpc.chapterTags.delete.useMutation({
    onSuccess: () => { refresh(); toast.success("Tag removed."); },
    onError: error => toast.error(`Could not remove tag: ${error.message}`),
  });

  const filteredChapters = useMemo(() => {
    if (selectedMemberId === "all") return chapters;
    return chapters.filter(chapter => tags.some(tag => tag.chapterId === chapter.id && String(tag.personId) === selectedMemberId));
  }, [chapters, selectedMemberId, tags]);

  const chapterTags = (chapterId: number) => tags.filter(tag => tag.chapterId === chapterId);
  const draftFor = (chapterId: number) => drafts[chapterId] ?? { personId: "", assetType: "both" as const };
  const updateDraft = (chapterId: number, patch: Partial<{ personId: string; assetType: "photo" | "media" | "both" }>) => {
    setDrafts(current => ({ ...current, [chapterId]: { ...draftFor(chapterId), ...patch } }));
  };
  const addMember = () => {
    if (!name.trim()) { toast.error("Enter a family member's name."); return; }
    createMember.mutate({ projectId, name: name.trim(), relationship: relationship.trim() || undefined, color });
  };
  const assignTag = (chapterId: number) => {
    const draft = draftFor(chapterId);
    if (!draft.personId) { toast.error("Choose a family member to tag."); return; }
    const duplicate = tags.some(tag => tag.chapterId === chapterId && tag.personId === Number(draft.personId) && tag.assetType === draft.assetType);
    if (duplicate) { toast.message("That tag is already assigned to this chapter."); return; }
    createTag.mutate({ chapterId, personId: Number(draft.personId), assetType: draft.assetType });
  };

  return (
    <div className="max-w-6xl mx-auto w-full space-y-7">
      <div>
        <h2 className="font-display text-3xl font-semibold text-foreground flex items-center gap-3"><Tags className="w-8 h-8 text-primary" />People & Memory Tags</h2>
        <p className="mt-2 text-muted-foreground max-w-3xl">Tag the people who appear in each chapter photo or recording. Then filter the dashboard to see every story connected to one family member.</p>
      </div>

      <div className="grid lg:grid-cols-[330px_1fr] gap-6">
        <Card className="p-6 h-fit">
          <div className="flex items-center gap-2 mb-4"><UserRound className="w-5 h-5 text-primary" /><h3 className="font-display text-xl font-semibold">Family members</h3></div>
          <div className="space-y-3">
            <div><Label htmlFor="member-name">Name</Label><Input id="member-name" className="mt-1" value={name} onChange={event => setName(event.target.value)} placeholder="Grandma Rose" maxLength={255} /></div>
            <div><Label htmlFor="member-relationship">Relationship <span className="text-muted-foreground">(optional)</span></Label><Input id="member-relationship" className="mt-1" value={relationship} onChange={event => setRelationship(event.target.value)} placeholder="Grandmother" maxLength={128} /></div>
            <div><Label>Tag color</Label><div className="flex gap-2 mt-2">{COLORS.map(option => <button key={option} type="button" aria-label={`Choose ${option}`} onClick={() => setColor(option)} className={`w-7 h-7 rounded-full border-2 transition-transform ${color === option ? "border-foreground scale-110" : "border-transparent"}`} style={{ backgroundColor: option }} />)}</div></div>
            <Button className="w-full" onClick={addMember} disabled={createMember.isPending}>{createMember.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}Add Person</Button>
          </div>
          <div className="mt-6 pt-5 border-t border-border space-y-2">
            {membersQuery.isLoading ? <div className="text-sm text-muted-foreground flex gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading people…</div> : members.length === 0 ? <p className="text-sm text-muted-foreground">Add a family member, then tag the stories that include them.</p> : members.map(member => (
              <div key={member.id} className="flex items-center gap-2 rounded-lg bg-secondary/35 p-2.5">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: member.color }} />
                <div className="min-w-0 flex-1"><p className="text-sm font-medium truncate">{member.name}</p>{member.relationship && <p className="text-xs text-muted-foreground truncate">{member.relationship}</p>}</div>
                <Button variant="ghost" size="icon" className="w-7 h-7 text-muted-foreground hover:text-destructive" disabled={deleteMember.isPending} onClick={() => deleteMember.mutate({ id: member.id })}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3"><Filter className="w-5 h-5 text-primary" /><div className="min-w-[180px]"><p className="font-medium">Filter family memories</p><p className="text-xs text-muted-foreground">Show all tagged photo and audio chapters for one person.</p></div><Select value={selectedMemberId} onValueChange={setSelectedMemberId}><SelectTrigger className="w-full sm:w-60 sm:ml-auto"><SelectValue placeholder="All family memories" /></SelectTrigger><SelectContent><SelectItem value="all">All family memories</SelectItem>{members.map(member => <SelectItem key={member.id} value={String(member.id)}>{member.name}</SelectItem>)}</SelectContent></Select></div>
          </Card>

          {filteredChapters.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">No tagged memories match this person yet.</Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredChapters.map(chapter => {
                const assigned = chapterTags(chapter.id);
                const draft = draftFor(chapter.id);
                return (
                  <Card key={chapter.id} className="p-5">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">{chapter.mediaUrl ? <Mic className="w-4 h-4" /> : <Image className="w-4 h-4" />}</div>
                      <div className="min-w-0"><p className="font-display text-lg font-semibold line-clamp-1">{chapter.chapterTitle || `Story ${chapter.slotNumber}`}</p><p className="text-xs text-muted-foreground mt-1 line-clamp-2">{chapter.chapterSummary || chapter.promptText}</p></div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-4 min-h-6">
                      {assigned.length === 0 ? <span className="text-xs text-muted-foreground">No people tagged yet</span> : assigned.map(tag => <Badge key={tag.id} variant="outline" className="gap-1 text-xs pr-1" style={{ borderColor: tag.person?.color || "#8b2727" }}><span className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.person?.color || "#8b2727" }} />{tag.person?.name || "Family member"}<button aria-label="Remove tag" className="ml-1 rounded hover:text-destructive" onClick={() => deleteTag.mutate({ id: tag.id })}><Trash2 className="w-3 h-3" /></button></Badge>)}
                    </div>
                    <div className="mt-4 pt-4 border-t border-border grid grid-cols-[1fr_110px_auto] gap-2">
                      <Select value={draft.personId || "none"} onValueChange={value => updateDraft(chapter.id, { personId: value === "none" ? "" : value })}><SelectTrigger><SelectValue placeholder="Choose person" /></SelectTrigger><SelectContent><SelectItem value="none">Choose person</SelectItem>{members.map(member => <SelectItem key={member.id} value={String(member.id)}>{member.name}</SelectItem>)}</SelectContent></Select>
                      <Select value={draft.assetType} onValueChange={value => updateDraft(chapter.id, { assetType: value as "photo" | "media" | "both" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="both">Photo + audio</SelectItem><SelectItem value="photo" disabled={!chapter.photoUrl}>Photo only</SelectItem><SelectItem value="media" disabled={!chapter.mediaUrl}>Audio only</SelectItem></SelectContent></Select>
                      <Button size="icon" aria-label="Assign tag" onClick={() => assignTag(chapter.id)} disabled={createTag.isPending || members.length === 0}><Plus className="w-4 h-4" /></Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
