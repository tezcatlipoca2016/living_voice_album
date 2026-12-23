import { describe, expect, it, vi } from "vitest";
import {
  MAX_PHOTO_BYTES,
  PHOTO_STORY_QUESTIONS,
  photoStoryQuestions,
  savePhotoStory,
  savePhotoStoryText,
  validateStoryPhoto,
  type PhotoUploadAttempt,
} from "./photoStory";
import { paginateStoryLines, photoStoryPrintableText, isDocumentedPhotoStory } from "./photoStoryPrint";
import { getExportEligibility } from "./exportUtils";

const photo = () =>
  new File(["synthetic family photo"], "family.png", { type: "image/png" });
const services = () => ({
  ensureProject: vi.fn().mockResolvedValue(7),
  listChapters: vi
    .fn()
    .mockResolvedValue([{ slotNumber: 1 }, { slotNumber: 8 }]),
  createChapter: vi.fn().mockResolvedValue({ id: 12 }),
  encode: vi.fn().mockResolvedValue("cGhvdG8="),
  upload: vi.fn().mockResolvedValue({ id: 12, photoUrl: "/saved-photo.png" }),
});

describe("photo-first stories", () => {
  it.each(["image/jpeg", "image/png", "image/webp", "image/gif"])(
    "accepts supported %s photos",
    type => {
      expect(() => validateStoryPhoto({ type, size: 100 })).not.toThrow();
    }
  );
  it.each(["image/svg+xml", "image/heic", "text/plain", ""])(
    "rejects unsupported %s files",
    type => {
      expect(() => validateStoryPhoto({ type, size: 100 })).toThrow("JPG, PNG");
    }
  );
  it("rejects empty and oversized photos", () => {
    expect(() => validateStoryPhoto({ type: "image/png", size: 0 })).toThrow(
      "empty"
    );
    expect(() =>
      validateStoryPhoto({ type: "image/png", size: MAX_PHOTO_BYTES + 1 })
    ).toThrow("12 MB");
  });
  it("validates and reads before creating a project or story", async () => {
    const api = services();
    await expect(
      savePhotoStory(
        new File(["not a photo"], "file.svg", { type: "image/svg+xml" }),
        {},
        api
      )
    ).rejects.toThrow("JPG");
    expect(api.ensureProject).not.toHaveBeenCalled();
    api.encode.mockRejectedValueOnce(new Error("File read failed"));
    await expect(savePhotoStory(photo(), {}, api)).rejects.toThrow(
      "File read failed"
    );
    expect(api.createChapter).not.toHaveBeenCalled();
    expect(api.ensureProject).not.toHaveBeenCalled();
  });
  it("starts one new entry after the highest slot without a required questionnaire", async () => {
    const api = services();
    const attempt: PhotoUploadAttempt = {};
    await savePhotoStory(photo(), attempt, api);
    expect(api.createChapter).toHaveBeenCalledWith({
      projectId: 7,
      slotNumber: 9,
      promptText: "What is the story behind this photo?",
    });
    expect(attempt).toEqual({ projectId: 7, chapterId: 12 });
    expect(api.upload).toHaveBeenCalledWith({
      chapterId: 12,
      photoData: "cGhvdG8=",
      contentType: "image/png",
    });
  });
  it("keeps the same project and chapter through an upload outage and retry", async () => {
    const api = services();
    const attempt: PhotoUploadAttempt = {};
    api.upload.mockRejectedValueOnce(new Error("Network outage"));
    await expect(savePhotoStory(photo(), attempt, api)).rejects.toThrow(
      "Network outage"
    );
    expect(attempt).toEqual({ projectId: 7, chapterId: 12 });
    await savePhotoStory(photo(), attempt, api);
    expect(api.ensureProject).toHaveBeenCalledTimes(1);
    expect(api.createChapter).toHaveBeenCalledTimes(1);
    expect(api.listChapters).toHaveBeenCalledTimes(1);
    expect(api.upload.mock.calls.map(call => call[0].chapterId)).toEqual([
      12, 12,
    ]);
  });
  it("does not reuse an existing photo chapter for a different selected image", async () => {
    const api = services();
    api.createChapter
      .mockResolvedValueOnce({ id: 12 })
      .mockResolvedValueOnce({ id: 13 });
    api.upload
      .mockResolvedValueOnce({ id: 12, photoUrl: "/first.png" })
      .mockResolvedValueOnce({ id: 13, photoUrl: "/second.png" });
    await savePhotoStory(photo(), { projectId: 7 }, api);
    await savePhotoStory(photo(), { projectId: 7 }, api);
    expect(api.createChapter).toHaveBeenCalledTimes(2);
    expect(api.ensureProject).not.toHaveBeenCalled();
    expect(api.upload.mock.calls.map(call => call[0].chapterId)).toEqual([
      12, 13,
    ]);
  });
  it("refuses to claim success without a matching saved photo", async () => {
    const api = services();
    api.upload.mockResolvedValueOnce(undefined);
    const attempt: PhotoUploadAttempt = { projectId: 7 };
    await expect(savePhotoStory(photo(), attempt, api)).rejects.toThrow(
      "not been confirmed"
    );
    expect(attempt.chapterId).toBe(12);
    api.upload.mockResolvedValueOnce({ id: 99, photoUrl: "/wrong-photo.png" });
    await expect(savePhotoStory(photo(), attempt, api)).rejects.toThrow(
      "not been confirmed"
    );
    expect(api.createChapter).toHaveBeenCalledTimes(1);
  });
  it("does not upload or return a phantom story after chapter creation failure", async () => {
    const api = services();
    api.createChapter.mockResolvedValueOnce(undefined);
    await expect(savePhotoStory(photo(), {}, api)).rejects.toThrow("prepare");
    expect(api.upload).not.toHaveBeenCalled();
  });
  it("saves typed text in the photo caption, independently of audio transcripts", async () => {
    const save = vi
      .fn()
      .mockResolvedValue({
        id: 12,
        photoCaption: "Grandpa at the zoo in 1997.",
      });
    await savePhotoStoryText(12, "Grandpa at the zoo in 1997.", save);
    expect(save).toHaveBeenCalledWith({
      chapterId: 12,
      photoCaption: "Grandpa at the zoo in 1997.",
    });
  });
  it("retains the caller's words through a failed or unconfirmed save", async () => {
    const words = "The story we want to keep.";
    const save = vi.fn().mockRejectedValueOnce(new Error("Offline"));
    await expect(savePhotoStoryText(12, words, save)).rejects.toThrow(
      "Offline"
    );
    save.mockResolvedValueOnce({ id: 12, photoCaption: "different text" });
    await expect(savePhotoStoryText(12, words, save)).rejects.toThrow(
      "words are still here"
    );
    save.mockResolvedValueOnce({ id: 12, photoCaption: words });
    await expect(savePhotoStoryText(12, words, save)).resolves.toMatchObject({
      photoCaption: words,
    });
  });
  it("caps written text before making a request, but permits explicit clearing", async () => {
    const save = vi.fn().mockResolvedValue({ id: 12, photoCaption: "" });
    await expect(
      savePhotoStoryText(12, "x".repeat(1501), save)
    ).rejects.toThrow("1,500");
    expect(save).not.toHaveBeenCalled();
    await savePhotoStoryText(12, "", save);
    expect(save).toHaveBeenCalledWith({ chapterId: 12, photoCaption: "" });
  });
  it("offers optional friendly starters and deduplicates custom questions", () => {
    expect(
      photoStoryQuestions([
        "  Who took the photo?  ",
        "",
        "Who took the photo?",
      ])
    ).toEqual([...PHOTO_STORY_QUESTIONS, "Who took the photo?"]);
  });
});

describe("photo story print consistency", () => {
  it("accepts either typed or transcribed text without requiring a recording", () => {
    expect(isDocumentedPhotoStory({ photoUrl: "/photo.png", photoCaption: "A written memory" })).toBe(true);
    expect(isDocumentedPhotoStory({ photoUrl: "/photo.png", transcript: "A spoken memory" })).toBe(true);
    expect(isDocumentedPhotoStory({ photoUrl: "/photo.png", photoCaption: "   " })).toBe(false);
    expect(isDocumentedPhotoStory({ photoCaption: "No photo yet" })).toBe(false);
  });
  it("includes typed and spoken versions rather than overwriting either", () => {
    expect(
      photoStoryPrintableText({
        photoCaption: "Written family memory",
        transcript: "Spoken memory",
      })
    ).toBe("Written family memory\n\nIn their own voice:\nSpoken memory");
  });
  it("handles written-only, voice-only, duplicate and missing text", () => {
    expect(photoStoryPrintableText({ photoCaption: "Typed" })).toBe("Typed");
    expect(photoStoryPrintableText({ transcript: "Spoken" })).toBe("Spoken");
    expect(
      photoStoryPrintableText({ photoCaption: " Same ", transcript: "Same" })
    ).toBe("Same");
    expect(photoStoryPrintableText({})).toBe("");
  });
  it("keeps every line in order across continuation pages", () => {
    const lines = Array.from(
      { length: 105 },
      (_, index) => `Family story line ${index}`
    );
    const pages = paginateStoryLines(lines);
    expect(pages.map(page => page.length)).toEqual([12, 40, 40, 13]);
    expect(pages.flat()).toEqual(lines);
  });
  it("includes written photo text in book eligibility even without a recording", () => {
    const chapter = {
      photoUrl: null,
      mediaUrl: null,
      transcript: null,
      chapterSummary: null,
      photoCaption: "Written memory",
    };
    expect(getExportEligibility([chapter]).completedChapters).toEqual([
      chapter,
    ]);
    expect(getExportEligibility([chapter]).audioChapters).toEqual([]);
  });
});
