export type RecordingState =
  | "idle"
  | "starting"
  | "recording"
  | "stopping"
  | "stopped"
  | "error";

export type RecordingComplete = (
  blob: Blob,
  durationSeconds: number
) => void | Promise<void>;

export interface RecordingSnapshot {
  state: RecordingState;
  error: string | null;
  durationSeconds: number;
  stream: MediaStream | null;
  recordingBlob: Blob | null;
}

export const initialRecordingSnapshot: RecordingSnapshot = {
  state: "idle",
  error: null,
  durationSeconds: 0,
  stream: null,
  recordingBlob: null,
};

export function recordingDeviceError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone/camera access was denied. Allow access in your browser settings, then try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone/camera was found. Connect a recording device and try again.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Your microphone/camera is unavailable or in use by another app. Close other recording apps and try again.";
  }
  if (name === "OverconstrainedError") {
    return "Your camera does not support the requested settings. Try audio only or another camera.";
  }
  return error instanceof Error
    ? error.message
    : "Failed to access recording devices.";
}

export function selectRecordingMimeType(mediaType: "audio" | "video"): string {
  const candidates =
    mediaType === "video"
      ? [
          "video/webm;codecs=vp9,opus",
          "video/webm;codecs=vp8,opus",
          "video/webm",
          "video/mp4",
        ]
      : [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/mp4",
          "audio/ogg;codecs=opus",
        ];
  return (
    candidates.find(type => {
      try {
        return (
          typeof MediaRecorder.isTypeSupported === "function" &&
          MediaRecorder.isTypeSupported(type)
        );
      } catch {
        return false;
      }
    }) ?? ""
  );
}

/** Browser resources are owned by a generation; reset invalidates all pending work. */
export class RecordingSession {
  private snapshot: RecordingSnapshot = { ...initialRecordingSnapshot };
  private listener: ((snapshot: RecordingSnapshot) => void) | null = null;
  private generation = 0;
  private recorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private removeTrackListeners: (() => void)[] = [];
  private startedAt = 0;
  private stoppedAt: number | null = null;

  getSnapshot() {
    return this.snapshot;
  }

  setListener(listener: ((snapshot: RecordingSnapshot) => void) | null) {
    this.listener = listener;
    listener?.(this.snapshot);
  }

  private update(patch: Partial<RecordingSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listener?.(this.snapshot);
  }

  private releaseDevices() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.removeTrackListeners.forEach(remove => remove());
    this.removeTrackListeners = [];
    this.mediaStream?.getTracks().forEach(track => track.stop());
    this.mediaStream = null;
  }

  private detachRecorder() {
    const recorder = this.recorder;
    this.recorder = null;
    if (!recorder) return;
    recorder.ondataavailable = null;
    recorder.onstop = null;
    recorder.onerror = null;
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* Device may already be disconnected. */
      }
    }
  }

  reset() {
    ++this.generation;
    this.detachRecorder();
    this.releaseDevices();
    this.stoppedAt = null;
    this.update({ ...initialRecordingSnapshot });
  }

  dispose() {
    this.listener = null;
    this.reset();
  }

  async start(
    mediaType: "audio" | "video",
    onComplete?: RecordingComplete
  ): Promise<boolean> {
    if (["starting", "recording", "stopping"].includes(this.snapshot.state))
      return false;
    this.reset();
    const generation = this.generation;
    this.update({ state: "starting" });
    try {
      if (globalThis.isSecureContext === false) {
        throw new Error(
          "Recording requires a secure connection. Open this page using HTTPS (or localhost)."
        );
      }
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        throw new Error(
          "Recording is not supported in this browser. Try a current version of Safari, Chrome, Edge, or Firefox."
        );
      }
      const stream = await navigator.mediaDevices.getUserMedia(
        mediaType === "video"
          ? {
              audio: true,
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            }
          : { audio: true }
      );
      if (generation !== this.generation) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      this.mediaStream = stream;
      const mimeType = selectRecordingMimeType(mediaType);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      this.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => {
        if (generation === this.generation && event.data.size > 0)
          chunks.push(event.data);
      };
      recorder.onstop = () => {
        if (generation !== this.generation) return;
        this.stoppedAt ??= Date.now();
        const duration = Math.max(
          1,
          Math.round((this.stoppedAt - this.startedAt) / 1000)
        );
        this.detachRecorder();
        this.releaseDevices();
        const blob = new Blob(chunks, {
          type:
            recorder.mimeType ||
            chunks.find(chunk => chunk.type)?.type ||
            mimeType,
        });
        this.update({
          state: "stopping",
          stream: null,
          durationSeconds: duration,
          recordingBlob: blob,
        });
        if (!blob.size) {
          this.update({
            state: "error",
            error:
              "No recording data was captured. Check your microphone/camera and try again.",
          });
          return;
        }
        // Callbacks can upload asynchronously. Keep the duplicate-start guard until they settle.
        void (async () => {
          try {
            await onComplete?.(blob, duration);
            if (generation === this.generation)
              this.update({ state: "stopped" });
          } catch (error) {
            if (generation === this.generation) {
              this.update({
                state: "error",
                error: `Recording captured, but processing failed: ${error instanceof Error ? error.message : "Please try again."}`,
              });
            }
          }
        })();
      };
      recorder.onerror = () => {
        if (generation !== this.generation) return;
        ++this.generation;
        this.detachRecorder();
        this.releaseDevices();
        this.update({
          state: "error",
          stream: null,
          error:
            "Recording was interrupted. Check your microphone/camera and try again.",
        });
      };
      stream.getTracks().forEach(track => {
        const onEnded = () => this.stop();
        track.addEventListener("ended", onEnded);
        this.removeTrackListeners.push(() =>
          track.removeEventListener("ended", onEnded)
        );
      });
      recorder.start();
      this.startedAt = Date.now();
      this.stoppedAt = null;
      this.update({ state: "recording", stream });
      this.timer = setInterval(() => {
        this.update({
          durationSeconds: Math.max(
            0,
            Math.round((Date.now() - this.startedAt) / 1000)
          ),
        });
      }, 1000);
      return true;
    } catch (error) {
      if (generation !== this.generation) return false;
      this.detachRecorder();
      this.releaseDevices();
      this.update({
        state: "error",
        stream: null,
        error: recordingDeviceError(error),
      });
      return false;
    }
  }

  stop() {
    if (this.snapshot.state === "starting") {
      this.reset();
      return;
    }
    if (this.snapshot.state !== "recording" || !this.recorder) return;
    this.stoppedAt = Date.now();
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.update({ state: "stopping" });
    try {
      this.recorder.stop();
      // MediaRecorder still flushes its final data/stop events after tracks are released.
      this.releaseDevices();
      this.update({ stream: null });
    } catch (error) {
      this.detachRecorder();
      this.releaseDevices();
      this.update({
        state: "error",
        stream: null,
        error: recordingDeviceError(error),
      });
    }
  }
}
