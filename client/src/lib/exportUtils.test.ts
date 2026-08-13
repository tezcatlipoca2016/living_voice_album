import { describe, expect, it } from "vitest";
import { filenamePart, getExportEligibility } from "./exportUtils";

describe("legacy export helpers", () => {
  it("creates a portable file name from a legacy book title", () => {
    expect(filenamePart("Rosemary & Joe: A Family Story!")).toBe("rosemary-joe-a-family-story");
    expect(filenamePart("***")).toBe("legacy-book");
  });

  it("only enables PDF and MP3 exports when the relevant chapter content exists", () => {
    const result = getExportEligibility([
      { photoUrl: "/photo.jpg", mediaUrl: null, transcript: null, chapterSummary: null },
      { photoUrl: null, mediaUrl: "/story.webm", transcript: "A family story", chapterSummary: null },
      { photoUrl: null, mediaUrl: null, transcript: null, chapterSummary: null },
    ]);

    expect(result.completedChapters).toHaveLength(2);
    expect(result.audioChapters).toHaveLength(1);
  });
});
