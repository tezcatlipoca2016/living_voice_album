import { useEffect, useState } from "react";
import { Eye, PanelTop, Type } from "lucide-react";
import { Switch } from "@/components/ui/switch";

type AccessibilityPrefs = {
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
};

const KEY = "living-voice-accessibility";
const defaultPrefs: AccessibilityPrefs = { largeText: false, highContrast: false, reducedMotion: false };

function applyPreferences(prefs: AccessibilityPrefs) {
  const root = document.documentElement;
  root.classList.toggle("accessibility-large-text", prefs.largeText);
  root.classList.toggle("accessibility-high-contrast", prefs.highContrast);
  root.classList.toggle("accessibility-reduced-motion", prefs.reducedMotion);
}

export function AccessibilityControls() {
  const [prefs, setPrefs] = useState<AccessibilityPrefs>(defaultPrefs);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      const next = saved ? { ...defaultPrefs, ...JSON.parse(saved) } : defaultPrefs;
      setPrefs(next);
      applyPreferences(next);
    } catch {
      applyPreferences(defaultPrefs);
    }
  }, []);

  const setPreference = (key: keyof AccessibilityPrefs, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    applyPreferences(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  return (
    <section aria-label="Accessibility controls" className="rounded-xl border border-border bg-secondary/25 p-3 group-data-[collapsible=icon]:hidden">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-2">Comfort controls</p>
      <div className="space-y-2.5">
        <label className="flex items-center justify-between gap-3 cursor-pointer"><span className="flex items-center gap-2 text-xs"><Type className="w-3.5 h-3.5 text-primary" />Larger text</span><Switch checked={prefs.largeText} onCheckedChange={value => setPreference("largeText", value)} /></label>
        <label className="flex items-center justify-between gap-3 cursor-pointer"><span className="flex items-center gap-2 text-xs"><Eye className="w-3.5 h-3.5 text-primary" />High contrast</span><Switch checked={prefs.highContrast} onCheckedChange={value => setPreference("highContrast", value)} /></label>
        <label className="flex items-center justify-between gap-3 cursor-pointer"><span className="flex items-center gap-2 text-xs"><PanelTop className="w-3.5 h-3.5 text-primary" />Less motion</span><Switch checked={prefs.reducedMotion} onCheckedChange={value => setPreference("reducedMotion", value)} /></label>
      </div>
    </section>
  );
}
