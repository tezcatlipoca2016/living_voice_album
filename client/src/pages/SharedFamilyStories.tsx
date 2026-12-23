import { useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { BookHeart, Cloud, Headphones, Loader2, LockKeyhole, Play, Quote } from "lucide-react";

function wordSize(count: number, max: number) {
  return `${16 + (max ? Math.round((count / max) * 26) : 0)}px`;
}

export default function SharedFamilyStories() {
  const [, params] = useRoute("/share/:token");
  const token = params?.token || "";
  const sharedQuery = trpc.shared.view.useQuery({ token }, { enabled: Boolean(token), retry: false });

  if (sharedQuery.isLoading) {
    return <div className="min-h-screen bg-secondary/20 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }
  if (sharedQuery.isError || !sharedQuery.data) {
    return (
      <div className="min-h-screen bg-secondary/20 flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl bg-background border border-border p-8 text-center shadow-sm">
          <LockKeyhole className="w-10 h-10 text-primary/60 mx-auto mb-4" />
          <h1 className="font-display text-2xl font-semibold">This family link is unavailable</h1>
          <p className="mt-3 text-sm text-muted-foreground">The link may have expired, been revoked, or been copied incorrectly. Please ask the family member who shared it to send a new link.</p>
        </div>
      </div>
    );
  }

  const { project, stories, words, includeMemoryLane, shareLabel } = sharedQuery.data;
  const maxCount = Math.max(...words.map(word => word.count), 1);
  return (
    <div className="min-h-screen bg-[#fbf8f2] text-foreground">
      <header className="border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="max-w-6xl mx-auto px-5 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-primary/10 text-primary grid place-items-center"><BookHeart className="w-5 h-5" /></div><div><p className="font-display text-lg font-semibold">Living Voice Album</p><p className="text-xs text-muted-foreground">Private family collection</p></div></div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="w-3.5 h-3.5" />Private link</div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-5 py-10">
        <section className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">{shareLabel || "A shared family collection"}</p>
          <h1 className="font-display text-4xl md:text-5xl font-semibold mt-3">{project.title}</h1>
          <p className="mt-4 text-muted-foreground">{project.recipientName ? `Stories shared in honor of ${project.recipientName}.` : "Stories, photographs, and voices preserved for family."}</p>
        </section>

        {includeMemoryLane && words.length > 0 && (
          <section className="mb-12 rounded-2xl border border-border bg-background p-7 md:p-9">
            <div className="flex items-center gap-2 mb-3"><Cloud className="w-5 h-5 text-primary" /><h2 className="font-display text-2xl font-semibold">Memory Lane</h2></div>
            <p className="text-sm text-muted-foreground mb-6">The people, places, and moments that appear across this family's shared memories.</p>
            <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-3">
              {words.map(word => <span key={word.text} className="font-display text-primary/85" style={{ fontSize: wordSize(word.count, maxCount) }}>{word.text}</span>)}
            </div>
          </section>
        )}

        <section>
          <div className="flex items-center gap-2 mb-6"><Headphones className="w-6 h-6 text-primary" /><h2 className="font-display text-3xl font-semibold">Shared Stories</h2></div>
          <div className="grid md:grid-cols-2 gap-6">
            {stories.map((story, index) => (
              <article key={story.id} className="rounded-2xl overflow-hidden border border-border bg-background shadow-sm">
                {story.photoUrl && <img src={story.photoUrl} alt="Family memory" className="w-full h-56 object-cover" />}
                <div className="p-6">
                  <p className="text-xs uppercase tracking-[0.16em] text-primary font-semibold">Story {String(index + 1).padStart(2, "0")}</p>
                  <h3 className="font-display text-2xl font-semibold mt-2">{story.chapterTitle || story.promptText}</h3>
                  {story.chapterSummary && <p className="text-sm text-muted-foreground mt-3">{story.chapterSummary}</p>}
                  {story.photoCaption && <p className="mt-4 text-base leading-7 whitespace-pre-wrap">{story.photoCaption}</p>}
                  {story.mediaUrl && <audio controls preload="metadata" className="w-full mt-5"><source src={story.mediaUrl} />Your browser does not support audio playback.</audio>}
                  {story.transcript && <details className="mt-5 group"><summary className="cursor-pointer text-sm font-medium flex items-center gap-2"><Quote className="w-4 h-4 text-primary" />Read transcript</summary><p className="mt-3 text-sm leading-6 text-muted-foreground whitespace-pre-wrap">{story.transcript}</p></details>}
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="mt-14 border-t border-border px-5 py-8 text-center text-xs text-muted-foreground">Shared privately through Living Voice Album.</footer>
    </div>
  );
}
