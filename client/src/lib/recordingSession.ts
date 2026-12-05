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

export interface RecordingChunk {
  blob: Blob;
  sequence: number;
  durationSeconds: number;
  mimeType: string;
}

/** Snapshotted at start. Storage failures must not interrupt the device recording. */
export interface RecordingJournalCallbacks {
  onChunk?: (chunk: RecordingChunk) => void | Promise<void>;
  /** Reset/unmount/device error: final available chunks have been delivered, but capture is partial. */
  onInterrupted?: () => void | Promise<void>;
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

interface Capture {
  recorder: MediaRecorder;
  stream: MediaStream;
  startedAt: number;
  stoppedAt: number | null;
  interrupted: boolean;
  removeTrackListeners: (() => void)[];
  released: boolean;
}

/** Browser resources are owned by a generation; reset invalidates normal completion,
 * but allows the old recorder's final data event to drain into its original journal. */
export class RecordingSession {
  private snapshot: RecordingSnapshot = { ...initialRecordingSnapshot };
  private listener: ((snapshot: RecordingSnapshot) => void) | null = null;
  private generation = 0;
  private capture: Capture | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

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

  private clearTimer() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private releaseDevices(capture: Capture) {
    if (capture.released) return;
    capture.released = true;
    capture.removeTrackListeners.forEach(remove => remove());
    capture.stream.getTracks().forEach(track => track.stop());
  }

  private interruptCapture() {
    this.clearTimer();
    const capture = this.capture;
    this.capture = null;
    if (!capture) return;
    capture.interrupted = true;
    capture.stoppedAt ??= Date.now();
    // Keep final data/stop handlers attached. stop() queues a final chunk in browsers.
    if (capture.recorder.state !== "inactive") {
      try {
        capture.recorder.stop();
      } catch {
        /* Already disconnected. Prior chunks remain safe. */
      }
    }
    this.releaseDevices(capture);
  }

  reset() {
    ++this.generation;
    this.interruptCapture();
    this.update({ ...initialRecordingSnapshot });
  }

  dispose() {
    this.listener = null;
    this.reset();
  }

  async start(
    mediaType: "audio" | "video",
    onComplete?: RecordingComplete,
    journal: RecordingJournalCallbacks = {}
  ): Promise<boolean> {
    if (["starting", "recording", "stopping"].includes(this.snapshot.state))
      return false;
    this.reset();
    const generation = this.generation;
    // Copy callback properties so callers cannot switch journals during a capture.
    const { onChunk, onInterrupted } = journal;
    this.update({ state: "starting" });
    let acquiredStream: MediaStream | null = null;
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
      acquiredStream = stream;
      if (generation !== this.generation) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      const mimeType = selectRecordingMimeType(mediaType);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const capture: Capture = {
        recorder,
        stream,
        startedAt: Date.now(),
        stoppedAt: null,
        interrupted: false,
        removeTrackListeners: [],
        released: false,
      };
      this.capture = capture;
      const chunks: Blob[] = [];
      let sequence = 0;
      let pendingChunks: Promise<void> | null = null;
      recorder.ondataavailable = event => {
        if (!event.data.size) return;
        chunks.push(event.data);
        const chunk: RecordingChunk = {
          blob: event.data,
          sequence: sequence++,
          durationSeconds: Math.max(
            0,
            Math.round(
              ((capture.stoppedAt ?? Date.now()) - capture.startedAt) / 1000
            )
          ),
          mimeType: recorder.mimeType || event.data.type || mimeType,
        };
        if (onChunk) {
          // Preserve delivery order, absorb storage errors, and still wait before completion.
          pendingChunks = (pendingChunks ?? Promise.resolve())
            .then(() => onChunk(chunk))
            .then(
              () => undefined,
              () => undefined
            );
        }
      };
      recorder.onstop = () => {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        capture.stoppedAt ??= Date.now();
        this.releaseDevices(capture);
        if (this.capture === capture) {
          this.capture = null;
          this.clearTimer();
        }
        if (capture.interrupted || generation !== this.generation) {
          void (pendingChunks ?? Promise.resolve())
            .then(() => onInterrupted?.())
            .catch(() => undefined);
          return;
        }
        const duration = Math.max(
          1,
          Math.round((capture.stoppedAt - capture.startedAt) / 1000)
        );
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
        // Do not start another capture while journal finalization/upload is pending.
        void (async () => {
          try {
            if (pendingChunks) await pendingChunks;
            if (generation !== this.generation) return;
            await onComplete?.(blob, duration);
            if (generation === this.generation)
              this.update({ state: "stopped" });
          } catch (error) {
            if (generation === this.generation)
              this.update({
                state: "error",
                error: `Recording captured, but processing failed: ${error instanceof Error ? error.message : "Please try again."}`,
              });
          }
        })();
      };
      recorder.onerror = () => {
        if (generation !== this.generation) return;
        ++this.generation;
        this.interruptCapture();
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
        capture.removeTrackListeners.push(() =>
          track.removeEventListener("ended", onEnded)
        );
      });
      recorder.start(1000);
      this.update({ state: "recording", stream });
      this.timer = setInterval(() => {
        this.update({
          durationSeconds: Math.max(
            0,
            Math.round((Date.now() - capture.startedAt) / 1000)
          ),
        });
      }, 1000);
      return true;
    } catch (error) {
      if (generation !== this.generation) return false;
      if (this.capture) this.interruptCapture();
      else acquiredStream?.getTracks().forEach(track => track.stop());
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
    const capture = this.capture;
    if (this.snapshot.state !== "recording" || !capture) return;
    capture.stoppedAt = Date.now();
    this.clearTimer();
    this.update({ state: "stopping" });
    try {
      capture.recorder.stop();
      // Browsers still deliver the final data/stop events after tracks are released.
      this.releaseDevices(capture);
      this.update({ stream: null });
    } catch (error) {
      this.interruptCapture();
      this.update({
        state: "error",
        stream: null,
        error: recordingDeviceError(error),
      });
    }
  }
}
