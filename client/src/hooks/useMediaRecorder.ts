import { useCallback, useRef, useState } from "react";

type RecordingState = "idle" | "recording" | "stopped" | "error";

interface UseMediaRecorderOptions {
  mediaType: "audio" | "video";
  onRecordingComplete?: (blob: Blob, durationSeconds: number) => void;
}

interface UseMediaRecorderReturn {
  state: RecordingState;
  error: string | null;
  durationSeconds: number;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  stream: MediaStream | null;
}

export function useMediaRecorder({
  mediaType,
  onRecordingComplete,
}: UseMediaRecorderOptions): UseMediaRecorderReturn {
  const [state, setState] = useState<RecordingState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onCompleteRef = useRef(onRecordingComplete);

  // Keep the callback ref updated
  onCompleteRef.current = onRecordingComplete;

  const startRecording = useCallback(async () => {
    setError(null);
    setDurationSeconds(0);
    chunksRef.current = [];

    try {
      const constraints: MediaStreamConstraints =
        mediaType === "video"
          ? { audio: true, video: { width: 1280, height: 720 } }
          : { audio: true };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Determine the best supported mime type
      const mimeTypes =
        mediaType === "video"
          ? [
              "video/webm;codecs=vp9,opus",
              "video/webm;codecs=vp8,opus",
              "video/webm",
            ]
          : [
              "audio/webm;codecs=opus",
              "audio/webm",
              "audio/mp4",
            ];

      let selectedMimeType = "";
      for (const type of mimeTypes) {
        if (MediaRecorder.isTypeSupported(type)) {
          selectedMimeType = type;
          break;
        }
      }

      const recorder = selectedMimeType
        ? new MediaRecorder(stream, { mimeType: selectedMimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || (mediaType === "video" ? "video/webm" : "audio/webm"),
        });

        const duration = Math.round((Date.now() - startTimeRef.current) / 1000);
        setDurationSeconds(duration);

        // Stop all tracks
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }

        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        setState("stopped");
        onCompleteRef.current?.(blob, duration);
      };

      recorder.onerror = () => {
        setError("Recording error occurred. Please try again.");
        setState("error");
      };

      recorder.start();
      startTimeRef.current = Date.now();
      setState("recording");

      // Timer
      timerRef.current = setInterval(() => {
        const elapsed = Math.round((Date.now() - startTimeRef.current) / 1000);
        setDurationSeconds(elapsed);
      }, 1000);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === "NotAllowedError"
            ? "Microphone/camera access was denied. Please allow access in your browser settings."
            : err.message
          : "Failed to access recording devices.";
      setError(message);
      setState("error");
    }
  }, [mediaType]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  return {
    state,
    error,
    durationSeconds,
    startRecording,
    stopRecording,
    stream: streamRef.current,
  };
}
