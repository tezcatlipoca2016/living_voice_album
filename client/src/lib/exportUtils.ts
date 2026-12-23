export type ExportableChapter = {
  photoUrl: string | null;
  mediaUrl: string | null;
  transcript: string | null;
  chapterSummary: string | null;
  photoCaption?: string | null;
};

export function filenamePart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "legacy-book";
}

export function getExportEligibility<T extends ExportableChapter>(chapters: T[]) {
  return {
    completedChapters: chapters.filter(chapter => Boolean(chapter.photoUrl || chapter.mediaUrl || chapter.transcript || chapter.chapterSummary || chapter.photoCaption)),
    audioChapters: chapters.filter(chapter => Boolean(chapter.mediaUrl)),
  };
}
