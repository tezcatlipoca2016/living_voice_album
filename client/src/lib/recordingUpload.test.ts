import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  recordingBlobToBase64,
  recordingFileExtension,
  uploadCapturedRecording,
  type PendingRecording,
} from "./recordingUpload";

class FakeReader {
  static mode: "success" | "error" | "abort" | "throw" | "invalid" | "empty" =
    "success";
  result: string | ArrayBuffer | null = null;
  error: Error | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  readAsDataURL() {
    if (FakeReader.mode === "throw") throw new Error("read exception");
    queueMicrotask(() => {
      if (FakeReader.mode === "error") {
        this.error = new Error("read error");
        this.onerror?.();
      } else if (FakeReader.mode === "abort") {
        this.onabort?.();
      } else {
        this.result =
          FakeReader.mode === "invalid"
            ? new ArrayBuffer(1)
            : FakeReader.mode === "empty"
              ? "data:audio/mp4;base64,"
              : "data:audio/mp4;base64,dm9pY2U=";
        this.onload?.();
      }
    });
  }
}

beforeEach(() => {
  FakeReader.mode = "success";
  vi.stubGlobal("FileReader", FakeReader);
});
afterEach(() => vi.unstubAllGlobals());

describe("recording upload", () => {
  const recording = (): PendingRecording => ({
    chapterId: 17,
    mediaType: "video",
    blob: new Blob(["voice"], { type: "video/mp4" }),
    durationSeconds: 23,
  });

  it("awaits the upload before resolving and uses the capture's chapter/mode and actual MIME", async () => {
    let resolveUpload!: () => void;
    const upload = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveUpload = resolve;
        })
    );
    let completed = false;
    const save = uploadCapturedRecording(recording(), upload).then(() => {
      completed = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(upload).toHaveBeenCalledWith({
      chapterId: 17,
      mediaType: "video",
      mediaData: "dm9pY2U=",
      contentType: "video/mp4",
      durationSeconds: 23,
    });
    expect(completed).toBe(false);
    resolveUpload();
    await save;
    expect(completed).toBe(true);
  });

  it("leaves the original blob and original target intact for retry after a rejected upload", async () => {
    const capture = recording();
    const blob = capture.blob;
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({});
    await expect(uploadCapturedRecording(capture, upload)).rejects.toThrow(
      "offline"
    );
    expect(capture.blob).toBe(blob);
    await uploadCapturedRecording(capture, upload);
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1][0]).toEqual(upload.mock.calls[0][0]);
  });

  it.each(["error", "abort", "throw", "invalid", "empty"] as const)(
    "rejects FileReader %s without uploading",
    async mode => {
      FakeReader.mode = mode;
      const upload = vi.fn();
      await expect(
        uploadCapturedRecording(recording(), upload)
      ).rejects.toBeInstanceOf(Error);
      expect(upload).not.toHaveBeenCalled();
    }
  );

  it("rejects empty recordings", async () => {
    await expect(
      uploadCapturedRecording({ ...recording(), blob: new Blob() }, vi.fn())
    ).rejects.toThrow("empty");
  });

  it("normalizes short recordings to the backend's positive duration requirement", async () => {
    const upload = vi.fn().mockResolvedValue({ recordingSaved: true });
    await uploadCapturedRecording(
      { ...recording(), durationSeconds: 0 },
      upload
    );
    expect(upload.mock.calls[0][0].durationSeconds).toBe(1);
  });

  it("rejects oversized captures before encoding while retaining the backup blob", async () => {
    const capture = recording();
    Object.defineProperty(capture.blob, "size", {
      value: 32 * 1024 * 1024 + 1,
    });
    const upload = vi.fn();
    await expect(uploadCapturedRecording(capture, upload)).rejects.toThrow(
      "32 MB"
    );
    expect(capture.blob.size).toBeGreaterThan(32 * 1024 * 1024);
    expect(upload).not.toHaveBeenCalled();
  });

  it("returns saved-media confirmation even when optional transcription/QR processing failed", async () => {
    const result = {
      recordingSaved: true,
      transcriptionStatus: "failed",
      transcriptionError: "temporary outage",
      qrCodeStatus: "failed",
    };
    await expect(
      uploadCapturedRecording(recording(), async () => result)
    ).resolves.toBe(result);
  });

  it("extracts base64 and chooses extensions matching real MIME types", async () => {
    expect(await recordingBlobToBase64(recording().blob)).toBe("dm9pY2U=");
    expect(recordingFileExtension("audio/mp4")).toBe("m4a");
    expect(recordingFileExtension("video/mp4")).toBe("mp4");
    expect(recordingFileExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(recordingFileExtension("audio/ogg;codecs=opus")).toBe("ogg");
    expect(recordingFileExtension("")).toBe("bin");
  });
});
