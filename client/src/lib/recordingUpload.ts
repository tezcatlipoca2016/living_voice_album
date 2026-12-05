export interface PendingRecording {
  chapterId: number;
  mediaType: "audio" | "video";
  blob: Blob;
  durationSeconds: number;
}

/** Reject read errors, aborts, and malformed results instead of hanging or posting empty data. */
export function recordingBlobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const cleanup = () => {
      reader.onload = null;
      reader.onerror = null;
      reader.onabort = null;
    };
    reader.onload = () => {
      const result = reader.result;
      cleanup();
      if (typeof result !== "string" || !/^data:[^,]*;base64,/.test(result)) {
        reject(
          new Error("Could not read the recording data. Please try again.")
        );
        return;
      }
      const encoded = result.slice(result.indexOf(",") + 1);
      if (!encoded) {
        reject(new Error("The selected file is empty."));
        return;
      }
      resolve(encoded);
    };
    reader.onerror = () => {
      const error = reader.error;
      cleanup();
      reject(
        error ?? new Error("Could not read the recording. Please try again.")
      );
    };
    reader.onabort = () => {
      cleanup();
      reject(
        new Error("Reading the recording was cancelled. Please try again.")
      );
    };
    try {
      reader.readAsDataURL(blob);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export function recordingFileExtension(type: string): string {
  const mime = type.split(";")[0].trim().toLowerCase();
  if (mime === "audio/mp4" || mime === "audio/x-m4a") return "m4a";
  if (mime === "video/mp4") return "mp4";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  if (mime === "audio/mpeg") return "mp3";
  if (mime.includes("webm")) return "webm";
  return "bin";
}

export async function uploadCapturedRecording<T>(
  recording: PendingRecording,
  upload: (input: {
    chapterId: number;
    mediaData: string;
    mediaType: "audio" | "video";
    contentType: string;
    durationSeconds: number;
  }) => Promise<T>
): Promise<T> {
  if (!recording.blob.size)
    throw new Error("The recording is empty. Please record again.");
  if (recording.blob.size > 32 * 1024 * 1024)
    throw new Error(
      "This recording exceeds the 32 MB upload limit. Download a backup and make a shorter recording."
    );
  const mediaData = await recordingBlobToBase64(recording.blob);
  return upload({
    chapterId: recording.chapterId,
    mediaData,
    mediaType: recording.mediaType,
    // Never label Safari MP4 (or another browser's output) as WebM.
    contentType: recording.blob.type || "application/octet-stream",
    durationSeconds: Math.max(1, Math.round(recording.durationSeconds)),
  });
}
