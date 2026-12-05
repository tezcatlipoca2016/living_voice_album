import { useCallback, useEffect, useRef, useState } from "react";
import {
  RecordingSession,
  type RecordingComplete,
  type RecordingSnapshot,
} from "@/lib/recordingSession";

export type { RecordingState } from "@/lib/recordingSession";

interface UseMediaRecorderOptions {
  mediaType: "audio" | "video";
  onRecordingComplete?: RecordingComplete;
}

export interface UseMediaRecorderReturn extends RecordingSnapshot {
  /** False on unsupported/denied/cancelled or duplicate starts; see error for details. */
  startRecording: () => Promise<boolean>;
  stopRecording: () => void;
  /** Discard capture without calling onRecordingComplete, including pending permission requests. */
  resetRecording: () => void;
}

export function useMediaRecorder({
  mediaType,
  onRecordingComplete,
}: UseMediaRecorderOptions): UseMediaRecorderReturn {
  const sessionRef = useRef<RecordingSession | null>(null);
  if (!sessionRef.current) sessionRef.current = new RecordingSession();
  const session = sessionRef.current;
  const [snapshot, setSnapshot] = useState(() => session.getSnapshot());
  const optionsRef = useRef({ mediaType, onRecordingComplete });
  optionsRef.current = { mediaType, onRecordingComplete };

  useEffect(() => {
    session.setListener(setSnapshot);
    return () => session.dispose();
  }, [session]);

  // Capture the callback at START, not when stop fires after props/chapter selection changes.
  const startRecording = useCallback(() => {
    const options = optionsRef.current;
    return session.start(options.mediaType, options.onRecordingComplete);
  }, [session]);
  const stopRecording = useCallback(() => session.stop(), [session]);
  const resetRecording = useCallback(() => session.reset(), [session]);

  return { ...snapshot, startRecording, stopRecording, resetRecording };
}
