import { afterEach, describe, expect, it, vi } from "vitest";
import {
  blobToBase64,
  nextChapterSlot,
  saveQuickRecording,
  type QuickRecordingDraft,
} from "./quickRecording";

function draft(): QuickRecordingDraft {
  return {
    projectId: 7,
    keyword: "Grandma",
    promptText: "Tell us about Grandma",
    blob: new Blob(["voice recording"], { type: "audio/mp4" }),
    durationSeconds: 3.6,
  };
}
function services() {
  return {
    listChapters: vi
      .fn()
      .mockResolvedValue([{ slotNumber: 2 }, { slotNumber: 8 }]),
    createChapter: vi.fn().mockResolvedValue({ id: 42 }),
    uploadRecording: vi
      .fn()
      .mockResolvedValue({ id: 42, mediaUrl: "/manus-storage/voice.m4a" }),
    encode: vi.fn().mockResolvedValue("dm9pY2U="),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("durable Memory Lane recordings", () => {
  it("creates one story entry and uploads actual MIME type and duration before marking it saved", async () => {
    const recording = draft();
    const api = services();
    expect(await saveQuickRecording(recording, api)).toBe(42);
    expect(api.createChapter).toHaveBeenCalledWith({
      projectId: 7,
      promptText: "Tell us about Grandma",
      slotNumber: 9,
    });
    expect(api.uploadRecording).toHaveBeenCalledWith({
      chapterId: 42,
      mediaType: "audio",
      mediaData: "dm9pY2U=",
      contentType: "audio/mp4",
      durationSeconds: 4,
    });
    expect(recording.saved).toBe(true);
  });

  it("normalizes a nonempty sub-second capture to a positive duration", async () => {
    const recording = { ...draft(), durationSeconds: 0.2 };
    const api = services();
    await saveQuickRecording(recording, api);
    expect(api.uploadRecording).toHaveBeenCalledWith(
      expect.objectContaining({ durationSeconds: 1 })
    );
  });

  it("retains the local audio and chapter ID after upload failure, then retries the SAME entry", async () => {
    const recording = draft();
    const original = recording.blob;
    const api = services();
    api.uploadRecording.mockRejectedValueOnce(new Error("offline"));
    await expect(saveQuickRecording(recording, api)).rejects.toThrow("offline");
    expect(recording.saved).not.toBe(true);
    expect(recording.chapterId).toBe(42);
    expect(recording.blob).toBe(original);
    await saveQuickRecording(recording, api);
    expect(api.createChapter).toHaveBeenCalledTimes(1);
    expect(api.uploadRecording).toHaveBeenCalledTimes(2);
    expect(recording.saved).toBe(true);
  });

  it("does not repeat a successful upload when save is retried", async () => {
    const recording = draft();
    const api = services();
    await saveQuickRecording(recording, api);
    await saveQuickRecording(recording, api);
    expect(api.uploadRecording).toHaveBeenCalledTimes(1);
    expect(api.createChapter).toHaveBeenCalledTimes(1);
  });

  it("does not create a phantom chapter when audio is empty or unreadable", async () => {
    const api = services();
    await expect(
      saveQuickRecording({ ...draft(), blob: new Blob([]) }, api)
    ).rejects.toThrow("empty");
    api.encode.mockRejectedValue(new Error("read failed"));
    await expect(saveQuickRecording(draft(), api)).rejects.toThrow(
      "read failed"
    );
    expect(api.createChapter).not.toHaveBeenCalled();
    expect(api.uploadRecording).not.toHaveBeenCalled();
  });

  it("never uploads if chapter creation failed", async () => {
    const api = services();
    api.createChapter.mockResolvedValue(undefined);
    const recording = draft();
    await expect(saveQuickRecording(recording, api)).rejects.toThrow(
      "create a story entry"
    );
    expect(recording.saved).not.toBe(true);
    expect(api.uploadRecording).not.toHaveBeenCalled();
  });

  it("chooses the next slot using the highest existing slot, not list length", () => {
    expect(nextChapterSlot([])).toBe(1);
    expect(
      nextChapterSlot([
        { slotNumber: 1 },
        { slotNumber: 19 },
        { slotNumber: 4 },
      ])
    ).toBe(20);
  });

  it("checkpoints the retry target before uploading", async () => {
    const recording = draft();
    const api = {
      ...services(),
      onChapterReady: vi.fn().mockResolvedValue(undefined),
    };
    await saveQuickRecording(recording, api);
    expect(api.onChapterReady).toHaveBeenCalledWith(42);
    expect(api.onChapterReady.mock.invocationCallOrder[0]).toBeLessThan(
      api.uploadRecording.mock.invocationCallOrder[0]
    );
  });

  it("retains the chapter when the pre-upload checkpoint fails", async () => {
    const recording = draft();
    const api = {
      ...services(),
      onChapterReady: vi.fn().mockRejectedValueOnce(new Error("storage full")),
    };
    await expect(saveQuickRecording(recording, api)).rejects.toThrow(
      "storage full"
    );
    expect(recording.chapterId).toBe(42);
    expect(api.uploadRecording).not.toHaveBeenCalled();
    api.onChapterReady.mockResolvedValue(undefined);
    await saveQuickRecording(recording, api);
    expect(api.createChapter).toHaveBeenCalledOnce();
  });

  it("surfaces FileReader failure instead of announcing a save", async () => {
    class BrokenReader {
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.onerror?.();
      }
    }
    vi.stubGlobal("FileReader", BrokenReader);
    await expect(blobToBase64(new Blob(["voice"]))).rejects.toThrow(
      "Could not read your recording"
    );
  });
});
