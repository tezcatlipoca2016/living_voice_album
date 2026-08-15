import { BookHeart, Camera, CheckCircle2, Mic, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface FirstBookGuideProps {
  onCreateBook: () => void;
}

const steps = [
  { icon: BookHeart, title: "Create the book", body: "Name the collection and the loved one whose stories you are preserving." },
  { icon: Mic, title: "Capture a voice", body: "Choose a gentle interview prompt and record one story at a time." },
  { icon: Camera, title: "Add a memory", body: "Pair each story with a photograph, transcript, and family details." },
];

export function FirstBookGuide({ onCreateBook }: FirstBookGuideProps) {
  return (
    <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/8 via-background to-secondary/30">
      <div className="p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-xl"><div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.15em] font-semibold text-primary"><Sparkles className="w-4 h-4" />A gentle place to begin</div><h2 className="font-display text-2xl md:text-3xl font-semibold mt-2">Your family’s first story is only a few moments away.</h2><p className="text-muted-foreground mt-2">We’ll keep the process simple: make the book, ask one meaningful question, then preserve what matters.</p></div>
          <Button size="lg" onClick={onCreateBook}><BookHeart className="w-5 h-5 mr-2" />Create Your First Book</Button>
        </div>
        <div className="grid md:grid-cols-3 gap-4 mt-7">
          {steps.map((step, index) => <div key={step.title} className="rounded-xl bg-background/80 border border-border/60 p-4"><div className="flex items-center gap-2 text-primary"><span className="w-6 h-6 rounded-full bg-primary/10 grid place-items-center text-xs font-bold">{index + 1}</span><step.icon className="w-4 h-4" /></div><h3 className="font-medium mt-3">{step.title}</h3><p className="text-sm text-muted-foreground mt-1 leading-5">{step.body}</p></div>)}
        </div>
        <p className="mt-5 text-xs text-muted-foreground flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-primary" />You can pause, return, and add more stories whenever you are ready.</p>
      </div>
    </Card>
  );
}
