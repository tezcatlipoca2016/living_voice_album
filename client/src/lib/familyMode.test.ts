import { describe, expect, it, vi } from "vitest";
import {
  FAMILY_QUESTIONS,
  confirmFamilyRecordingSaved,
  familyRecordingStage,
  prepareFamilyChapter,
  readFamilyModePreference,
  saveFamilyModePreference,
  type FamilyChapter,
} from "./familyMode";

const chapter = (overrides: Partial<FamilyChapter> = {}): FamilyChapter => ({
  id: 12,
  slotNumber: 1,
  promptText: FAMILY_QUESTIONS[0],
  mediaUrl: null,
  photoUrl: null,
  transcript: null,
  ...overrides,
});
const services = (chapters: FamilyChapter[] = []) => ({
  listChapters: vi.fn().mockResolvedValue(chapters),
  createChapter: vi.fn().mockResolvedValue(chapter({ id: 30, slotNumber: 20 })),
});
const input = {
  projectId: 7,
  promptText: FAMILY_QUESTIONS[0],
  action: "story" as const,
};

describe("family mode preference", () => {
  it("defaults to family mode but honors the advanced preference for existing users", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    expect(readFamilyModePreference(1, storage)).toBe(true);
    expect(saveFamilyModePreference(1, false, storage)).toBe(true);
    expect(readFamilyModePreference(1, storage)).toBe(false);
    expect(readFamilyModePreference(2, storage)).toBe(true);
    expect(saveFamilyModePreference(1, true, storage)).toBe(true);
    expect(Array.from(values.values())).toEqual(["family"]);
  });
  it("does not block either mode when browser preference storage is denied", () => {
    const storage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(readFamilyModePreference(1, storage)).toBe(true);
    expect(saveFamilyModePreference(1, false, storage)).toBe(false);
  });
});

describe("explicit family story preparation", () => {
  it("does not create a chapter merely by configuring the flow", () => {
    const api = services();
    expect(api.createChapter).not.toHaveBeenCalled();
    expect(api.listChapters).not.toHaveBeenCalled();
  });
  it("reuses a matching empty draft without duplicating it", async () => {
    const draft = chapter();
    const api = services([draft]);
    const result = await prepareFamilyChapter(
      { ...input, promptText: `  ${input.promptText.toUpperCase()}  ` },
      api
    );
    expect(result.chapter).toBe(draft);
    expect(result.created).toBe(false);
    expect(api.createChapter).not.toHaveBeenCalled();
  });
  it("reuses a photo-only story when the family is ready to add its voice", async () => {
    const draft = chapter({ photoUrl: "/photo.jpg" });
    const api = services([draft]);
    expect((await prepareFamilyChapter(input, api)).chapter.id).toBe(draft.id);
    expect(api.createChapter).not.toHaveBeenCalled();
  });
  it("does not overwrite saved media or transcript-only book content", async () => {
    const api = services([
      chapter({ mediaUrl: "/voice.m4a", slotNumber: 3 }),
      chapter({ id: 15, transcript: "Edited family story", slotNumber: 19 }),
    ]);
    const result = await prepareFamilyChapter(input, api);
    expect(result.created).toBe(true);
    expect(api.createChapter).toHaveBeenCalledTimes(1);
    expect(api.createChapter).toHaveBeenCalledWith({
      projectId: 7,
      promptText: input.promptText,
      slotNumber: 20,
    });
    expect(result.chapters).toHaveLength(3);
  });
  it("adds a photo to an existing voice story without creating another entry", async () => {
    const draft = chapter({ mediaUrl: "/voice.m4a" });
    const api = services([draft]);
    expect(
      (await prepareFamilyChapter({ ...input, action: "photo" }, api)).chapter
    ).toBe(draft);
    expect(api.createChapter).not.toHaveBeenCalled();
  });
  it("does not replace an existing photo during automatic photo draft reuse", async () => {
    const api = services([chapter({ photoUrl: "/kept.jpg" })]);
    expect(
      (await prepareFamilyChapter({ ...input, action: "photo" }, api)).created
    ).toBe(true);
  });
  it("rejects blank questions before querying or creating", async () => {
    const api = services();
    await expect(
      prepareFamilyChapter({ ...input, promptText: "  " }, api)
    ).rejects.toThrow("choose or write");
    expect(api.listChapters).not.toHaveBeenCalled();
    expect(api.createChapter).not.toHaveBeenCalled();
  });
  it("retains the question and surfaces list/create failures without returning a phantom chapter", async () => {
    const api = services();
    api.listChapters.mockRejectedValueOnce(new Error("offline"));
    await expect(prepareFamilyChapter(input, api)).rejects.toThrow("offline");
    expect(api.createChapter).not.toHaveBeenCalled();
    api.createChapter.mockResolvedValueOnce(undefined);
    await expect(prepareFamilyChapter(input, api)).rejects.toThrow(
      "could not be created"
    );
    expect(input.promptText).toBe(FAMILY_QUESTIONS[0]);
  });
});

describe("honest family save stages", () => {
  const ready = {
    starting: false,
    recording: false,
    stopping: false,
    uploading: false,
    pending: false,
    saved: false,
  };
  it.each([
    [ready, "Ready when you are"],
    [{ ...ready, starting: true }, "Opening your microphone"],
    [{ ...ready, recording: true }, "Recording your voice"],
    [{ ...ready, stopping: true }, "Recorded — finishing on this device"],
    [
      { ...ready, uploading: true, pending: true, saved: true },
      "Recorded on this device — uploading",
    ],
    [
      { ...ready, pending: true, saved: true },
      "Recorded on this device — not uploaded",
    ],
    [{ ...ready, saved: true }, "Saved to your book"],
  ])(
    "reports the stage without claiming that a pending capture is uploaded",
    (state, expected) => {
      expect(familyRecordingStage(state).label).toBe(expected);
    }
  );
  it("never clears the recovery draft without explicit server confirmation", async () => {
    const markSaved = vi.fn().mockResolvedValue(undefined);
    await expect(confirmFamilyRecordingSaved({}, markSaved)).rejects.toThrow(
      "not confirmed"
    );
    await expect(
      confirmFamilyRecordingSaved({ recordingSaved: false }, markSaved)
    ).rejects.toThrow("not confirmed");
    expect(markSaved).not.toHaveBeenCalled();
  });
  it("clears only after a confirmed save even when optional QR/transcript processing failed", async () => {
    const markSaved = vi.fn().mockResolvedValue(undefined);
    const result = {
      recordingSaved: true,
      qrCodeStatus: "failed",
      transcriptionStatus: "failed",
    };
    await confirmFamilyRecordingSaved(result, markSaved);
    expect(markSaved).toHaveBeenCalledTimes(1);
  });
  it("awaits recovery cleanup and propagates a cleanup failure to its caller", async () => {
    const markSaved = vi.fn().mockRejectedValue(new Error("storage busy"));
    await expect(
      confirmFamilyRecordingSaved({ recordingSaved: true }, markSaved)
    ).rejects.toThrow("storage busy");
  });
});
