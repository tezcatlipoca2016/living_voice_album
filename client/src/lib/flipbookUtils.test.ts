import { describe, expect, it } from "vitest";
import { buildFlipbookPagePlan } from "./flipbookUtils";

describe("flipbook page plan", () => {
  it("includes cover, dedication, timeline, and saved layout pages in reading order", () => {
    const plan = buildFlipbookPagePlan({ hasDedication: true, hasTimeline: true, layoutPages: [{ id: 4, pageNumber: 1 }, { id: 5, pageNumber: 2 }], chapters: [{ id: 1 }] });
    expect(plan.map(page => page.kind)).toEqual(["cover", "dedication", "timeline", "layout", "layout"]);
    expect(plan[3].pageNumber).toBe(1);
  });

  it("falls back to chapter story pages when no layout pages are saved", () => {
    const plan = buildFlipbookPagePlan({ hasDedication: false, hasTimeline: false, layoutPages: [], chapters: [{ id: 1 }, { id: 2 }] });
    expect(plan.map(page => page.kind)).toEqual(["cover", "story", "story"]);
  });
});
