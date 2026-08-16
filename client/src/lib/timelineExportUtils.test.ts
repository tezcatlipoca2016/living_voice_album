import { describe, expect, it } from "vitest";
import { paginateTimelineEntries } from "./timelineExportUtils";

describe("timeline export pagination", () => {
  it("keeps timeline moments in chronological order across print-ready pages", () => {
    const entries = Array.from({ length: 8 }, (_, index) => ({ id: index + 1, title: `Moment ${index + 1}`, dateLabel: null, year: 1990 + index, description: null }));
    const pages = paginateTimelineEntries(entries, 7);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveLength(7);
    expect(pages[1][0].title).toBe("Moment 8");
  });

  it("does not create an empty timeline spread", () => {
    expect(paginateTimelineEntries([])).toEqual([]);
  });
});
