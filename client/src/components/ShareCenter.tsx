import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { Check, Copy, Link2, Loader2, LockKeyhole, Mic, ShieldCheck, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

type ShareChapter = {
  id: number;
  slotNumber: number;
  promptText: string;
  chapterTitle: string | null;
  mediaUrl: string | null;
  mediaType: "audio" | "video" | null;
};

interface ShareCenterProps {
  projectId: number;
  projectTitle: string;
  chapters: ShareChapter[];
}

export function ShareCenter({ projectId, projectTitle, chapters }: ShareCenterProps) {
  const shareableChapters = useMemo(() => chapters.filter(chapter => Boolean(chapter.mediaUrl)), [chapters]);
  const [selectedIds, setSelectedIds] = useState<number[]>(() => shareableChapters.map(chapter => chapter.id));
  const [label, setLabel] = useState("");
  const [includeMemoryLane, setIncludeMemoryLane] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState("30");
  const [latestToken, setLatestToken] = useState<string | null>(null);
  const shareLinksQuery = trpc.shareLinks.list.useQuery({ projectId });
  const utils = trpc.useUtils();

  const createMutation = trpc.shareLinks.create.useMutation({
    onSuccess: (link) => {
      setLatestToken(link.token);
      setLabel("");
      utils.shareLinks.list.invalidate({ projectId });
      toast.success("Private family link created.");
    },
    onError: error => toast.error(`Could not create share link: ${error.message}`),
  });
  const revokeMutation = trpc.shareLinks.revoke.useMutation({
    onSuccess: () => {
      utils.shareLinks.list.invalidate({ projectId });
      toast.success("Share link revoked.");
    },
    onError: error => toast.error(`Could not revoke link: ${error.message}`),
  });

  const shareUrl = (token: string) => `${window.location.origin}/share/${token}`;
  const toggleChapter = (chapterId: number, checked: boolean) => {
    setSelectedIds(current => checked ? Array.from(new Set([...current, chapterId])) : current.filter(id => id !== chapterId));
  };
  const copyLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(shareUrl(token));
      toast.success("Private link copied to clipboard.");
    } catch {
      toast.error("Could not copy the link. Please select and copy it manually.");
    }
  };
  const createShare = () => {
    const days = Number(expiresInDays);
    if (!selectedIds.length) {
      toast.error("Select at least one recorded story to share.");
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      toast.error("Choose an expiration between 1 and 365 days.");
      return;
    }
    createMutation.mutate({
      projectId,
      chapterIds: selectedIds,
      label: label.trim() || undefined,
      includeMemoryLane,
      expiresInDays: days,
    });
  };

  return (
    <div className="max-w-5xl mx-auto w-full">
      <div className="mb-7">
        <h2 className="font-display text-3xl font-semibold text-foreground flex items-center gap-3">
          <Users className="w-8 h-8 text-primary" />
          Private Family Sharing
        </h2>
        <p className="mt-2 text-muted-foreground max-w-3xl">
          Create a private, revocable link for a relative. They can enjoy only the stories you choose and, if enabled, explore the Memory Lane word cloud—no account required.
        </p>
      </div>

      <div className="grid lg:grid-cols-[1.3fr_0.7fr] gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-5">
            <LockKeyhole className="w-5 h-5 text-primary" />
            <h3 className="font-display text-xl font-semibold">Create a private link</h3>
          </div>
          {shareableChapters.length === 0 ? (
            <div className="rounded-xl bg-secondary/40 p-6 text-center text-sm text-muted-foreground">
              Record at least one audio or video story before sharing with family.
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 gap-4 mb-5">
                <div className="space-y-2">
                  <Label htmlFor="share-label">Link label <span className="text-muted-foreground">(optional)</span></Label>
                  <Input id="share-label" value={label} onChange={event => setLabel(event.target.value)} placeholder="For Aunt Marie" maxLength={255} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="share-expiry">Expires after (days)</Label>
                  <Input id="share-expiry" inputMode="numeric" value={expiresInDays} onChange={event => setExpiresInDays(event.target.value)} maxLength={3} />
                </div>
              </div>

              <div className="rounded-xl border border-border p-4 mb-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">Include Memory Lane</p>
                    <p className="text-xs text-muted-foreground mt-1">Let guests view the read-only word cloud.</p>
                  </div>
                  <Switch checked={includeMemoryLane} onCheckedChange={setIncludeMemoryLane} />
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium mb-3">Choose stories to share</legend>
                {shareableChapters.map(chapter => {
                  const checked = selectedIds.includes(chapter.id);
                  return (
                    <label key={chapter.id} className="flex items-center gap-3 cursor-pointer rounded-xl border border-border p-3 hover:border-primary/40 transition-colors">
                      <Checkbox checked={checked} onCheckedChange={value => toggleChapter(chapter.id, value === true)} />
                      <Mic className="w-4 h-4 text-primary shrink-0" />
                      <span className="text-sm font-medium flex-1">{chapter.chapterTitle || `Story ${chapter.slotNumber}`}</span>
                      <Badge variant="outline" className="text-[10px]">{chapter.mediaType || "audio"}</Badge>
                    </label>
                  );
                })}
              </fieldset>

              <Button className="w-full mt-6" size="lg" onClick={createShare} disabled={createMutation.isPending}>
                {createMutation.isPending ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Link2 className="w-5 h-5 mr-2" />}
                Create Private Share Link
              </Button>
            </>
          )}
        </Card>

        <Card className="p-6 h-fit bg-secondary/25">
          <ShieldCheck className="w-8 h-8 text-primary mb-4" />
          <h3 className="font-display text-xl font-semibold">Private by design</h3>
          <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
            <li>• Each link has an unguessable secure token.</li>
            <li>• Guests see only selected stories—not your dashboard.</li>
            <li>• Links automatically expire and can be revoked instantly.</li>
            <li>• Audio and photo access is delivered through temporary signed URLs.</li>
          </ul>
        </Card>
      </div>

      {latestToken && (
        <Card className="mt-6 p-5 border-primary/30 bg-primary/5">
          <div className="flex items-start gap-3">
            <Check className="w-5 h-5 text-primary mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-medium">Your private link is ready</p>
              <p className="text-xs text-muted-foreground mt-1 break-all">{shareUrl(latestToken)}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => copyLink(latestToken)}><Copy className="w-4 h-4 mr-2" />Copy</Button>
          </div>
        </Card>
      )}

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold mb-3">Active and past links</h3>
        {shareLinksQuery.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" />Loading links…</div>
        ) : !shareLinksQuery.data?.length ? (
          <p className="text-sm text-muted-foreground">No private links created for “{projectTitle}” yet.</p>
        ) : (
          <div className="space-y-3">
            {shareLinksQuery.data.map(link => {
              const isExpired = link.expiresAt ? new Date(link.expiresAt).getTime() < Date.now() : false;
              const inactive = Boolean(link.revokedAt || isExpired);
              return (
                <Card key={link.id} className="p-4 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[190px]">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{link.label || "Private family link"}</span>
                      <Badge variant={inactive ? "outline" : "default"} className="text-[10px]">{link.revokedAt ? "revoked" : isExpired ? "expired" : "active"}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {link.chapterIds.length} stor{link.chapterIds.length === 1 ? "y" : "ies"} · {link.includeMemoryLane ? "Memory Lane included" : "Stories only"} · {link.expiresAt ? `expires ${new Date(link.expiresAt).toLocaleDateString()}` : "no expiry"}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" disabled={inactive} onClick={() => copyLink(link.token)}><Copy className="w-4 h-4 mr-2" />Copy</Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={inactive || revokeMutation.isPending} onClick={() => revokeMutation.mutate({ id: link.id })}><Trash2 className="w-4 h-4 mr-2" />Revoke</Button>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
