export type FlipbookPagePlan = { id: string; kind: "cover" | "dedication" | "timeline" | "layout" | "story"; pageId?: number; pageNumber?: number; chapterId?: number };

export function buildFlipbookPagePlan(input: {
  hasDedication: boolean;
  hasTimeline: boolean;
  layoutPages: Array<{ id: number; pageNumber: number }>;
  chapters: Array<{ id: number }>;
}): FlipbookPagePlan[] {
  const plan: FlipbookPagePlan[] = [{ id: "cover", kind: "cover" }];
  if (input.hasDedication) plan.push({ id: "dedication", kind: "dedication" });
  if (input.hasTimeline) plan.push({ id: "timeline", kind: "timeline" });
  if (input.layoutPages.length) plan.push(...input.layoutPages.map(page => ({ id: `layout-${page.id}`, kind: "layout" as const, pageId: page.id, pageNumber: page.pageNumber })));
  else plan.push(...input.chapters.map(chapter => ({ id: `story-${chapter.id}`, kind: "story" as const, chapterId: chapter.id })));
  return plan;
}
