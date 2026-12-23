export function photoStoryPrintableText(chapter: {
  photoCaption?: string | null;
  transcript?: string | null;
}): string {
  const written = chapter.photoCaption?.trim() ?? "";
  const spoken = chapter.transcript?.trim() ?? "";
  if (written && spoken && written !== spoken) {
    return `${written}\n\nIn their own voice:\n${spoken}`;
  }
  return written || spoken;
}

/** Preserve every line; the first story page reserves space for its photo and QR. */
export function paginateStoryLines(
  lines: string[],
  firstPageLines = 12,
  continuationLines = 40
): string[][] {
  if (firstPageLines < 1 || continuationLines < 1)
    throw new Error("Page capacity must be positive.");
  const pages = [lines.slice(0, firstPageLines)];
  for (
    let index = firstPageLines;
    index < lines.length;
    index += continuationLines
  ) {
    pages.push(lines.slice(index, index + continuationLines));
  }
  return pages;
}

export function isDocumentedPhotoStory(chapter: {
  photoUrl?: string | null;
  photoCaption?: string | null;
  transcript?: string | null;
}): boolean {
  return Boolean(
    chapter.photoUrl &&
      (chapter.photoCaption?.trim() || chapter.transcript?.trim())
  );
}
