import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordingSession, selectRecordingMimeType } from "./recordingSession";

class FakeTrack extends EventTarget {
  stop = vi.fn();
}
class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static isTypeSupported = vi.fn((type: string) => type.includes("webm"));
  state = "inactive";
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  stop = vi.fn(() => {
    this.state = "inactive";
  });
  start = vi.fn(() => {
    this.state = "recording";
  });
  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    this.mimeType = options?.mimeType ?? "audio/mp4";
    FakeRecorder.instances.push(this);
  }
  finish(data = "voice") {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([data], { type: this.mimeType }) });
    this.onstop?.();
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

let session: RecordingSession;
let track: FakeTrack;
let stream: MediaStream;
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  FakeRecorder.instances = [];
  FakeRecorder.isTypeSupported.mockImplementation(type =>
    type.includes("webm")
  );
  track = new FakeTrack();
  stream = { getTracks: () => [track] } as unknown as MediaStream;
  getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("isSecureContext", true);
  session = new RecordingSession();
});

afterEach(() => {
  session.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("recording lifecycle", () => {
  it("starts with one-second chunks, delivers sequence order and drains journal before completion", async () => {
    const firstWrite = deferred<void>();
    const events: string[] = [];
    const onChunk = vi.fn(async ({ sequence }: { sequence: number }) => {
      events.push(`chunk-${sequence}`);
      if (sequence === 0) await firstWrite.promise;
    });
    const complete = vi.fn(() => {
      events.push("complete");
    });
    await session.start("audio", complete, { onChunk });
    const recorder = FakeRecorder.instances[0];
    expect(recorder.start).toHaveBeenCalledWith(1000);
    recorder.ondataavailable?.({ data: new Blob(["a"]) });
    recorder.ondataavailable?.({ data: new Blob(["b"]) });
    session.stop();
    recorder.finish("c");
    await Promise.resolve();
    expect(events).toEqual(["chunk-0"]);
    expect(complete).not.toHaveBeenCalled();
    firstWrite.resolve();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(events).toEqual(["chunk-0", "chunk-1", "chunk-2", "complete"]);
    expect(onChunk.mock.calls.map(([chunk]) => chunk.sequence)).toEqual([
      0, 1, 2,
    ]);
    expect(await complete.mock.calls[0]?.[0]?.text?.()).toBe("abc");
    expect(await session.getSnapshot().recordingBlob?.text()).toBe("abc");
  });

  it("does not let journal errors interrupt capture or suppress in-memory completion", async () => {
    const complete = vi.fn();
    await session.start("audio", complete, {
      onChunk: () => {
        throw new Error("quota");
      },
    });
    const recorder = FakeRecorder.instances[0];
    recorder.ondataavailable?.({ data: new Blob(["first"]) });
    expect(session.getSnapshot().state).toBe("recording");
    session.stop();
    recorder.finish("last");
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(await complete.mock.calls[0][0].text()).toBe("firstlast");
    expect(session.getSnapshot().state).toBe("stopped");
  });

  it("drains late final data into the original journal after disposal without uploading", async () => {
    const onChunk = vi.fn();
    const onInterrupted = vi.fn();
    const complete = vi.fn();
    await session.start("audio", complete, { onChunk, onInterrupted });
    const recorder = FakeRecorder.instances[0];
    recorder.ondataavailable?.({ data: new Blob(["before"]) });
    session.dispose();
    recorder.finish("after");
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(onChunk.mock.calls.map(([chunk]) => chunk.sequence)).toEqual([0, 1]);
    expect(onInterrupted).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();
  });

  it("never sends old pending chunks/completion to a newly started generation", async () => {
    const pending = deferred<void>();
    const oldComplete = vi.fn();
    const oldChunk = vi.fn(() => pending.promise);
    await session.start("audio", oldComplete, { onChunk: oldChunk });
    session.stop();
    FakeRecorder.instances[0].finish();
    await Promise.resolve();
    session.reset();
    const nextChunk = vi.fn();
    await session.start("audio", undefined, { onChunk: nextChunk });
    pending.resolve();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(nextChunk).not.toHaveBeenCalled();
    expect(oldComplete).not.toHaveBeenCalled();
    expect(session.getSnapshot().state).toBe("recording");
  });

  it("guards duplicate starts during permission requests, recording, and async completion", async () => {
    const permission = deferred<MediaStream>();
    const processing = deferred<void>();
    const complete = vi.fn(() => processing.promise);
    getUserMedia.mockReturnValue(permission.promise);
    const first = session.start("audio", complete);
    expect(session.getSnapshot().state).toBe("starting");
    expect(await session.start("audio")).toBe(false);
    permission.resolve(stream);
    expect(await first).toBe(true);
    expect(await session.start("audio")).toBe(false);
    session.stop();
    FakeRecorder.instances[0].finish();
    expect(session.getSnapshot().state).toBe("stopping");
    expect(await session.start("audio")).toBe(false);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    processing.resolve();
    await Promise.resolve();
    expect(session.getSnapshot().state).toBe("stopped");
  });

  it("releases devices immediately on stop and excludes delayed upload/stop-event time from duration", async () => {
    const complete = vi.fn();
    await session.start("audio", complete);
    vi.advanceTimersByTime(3400);
    session.stop();
    session.stop();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(FakeRecorder.instances[0].stop).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(20_000);
    FakeRecorder.instances[0].finish();
    await Promise.resolve();
    expect(complete).toHaveBeenCalledWith(expect.any(Blob), 3);
    expect(session.getSnapshot()).toMatchObject({
      state: "stopped",
      durationSeconds: 3,
      stream: null,
    });
  });

  it("discards pending permission streams and never calls completion after reset", async () => {
    const permission = deferred<MediaStream>();
    getUserMedia.mockReturnValue(permission.promise);
    const complete = vi.fn();
    const start = session.start("audio", complete);
    session.reset();
    permission.resolve(stream);
    expect(await start).toBe(false);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();
    expect(session.getSnapshot().state).toBe("idle");
  });

  it("discards an active capture and late stop events without posting", async () => {
    const complete = vi.fn();
    await session.start("audio", complete);
    const recorder = FakeRecorder.instances[0];
    const lateOnStop = recorder.onstop;
    session.reset();
    lateOnStop?.();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();
    expect(session.getSnapshot()).toMatchObject({
      state: "idle",
      recordingBlob: null,
      durationSeconds: 0,
    });
  });

  it("cleans up and suppresses completion on unmount/dispose", async () => {
    const complete = vi.fn();
    const listener = vi.fn();
    session.setListener(listener);
    await session.start("video", complete);
    listener.mockClear();
    session.dispose();
    FakeRecorder.instances[0].finish();
    expect(listener).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports async callback failures without losing captured bytes or leaking tracks", async () => {
    await session.start("audio", async () => {
      throw new Error("offline");
    });
    session.stop();
    FakeRecorder.instances[0].finish();
    await Promise.resolve();
    expect(session.getSnapshot()).toMatchObject({
      state: "error",
      stream: null,
    });
    expect(session.getSnapshot().error).toContain("offline");
    expect(session.getSnapshot().recordingBlob?.size).toBeGreaterThan(0);
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("does not let a stale async completion change a reset/new session", async () => {
    const processing = deferred<void>();
    await session.start("audio", () => processing.promise);
    session.stop();
    FakeRecorder.instances[0].finish();
    session.reset();
    await session.start("audio");
    processing.resolve();
    await Promise.resolve();
    expect(session.getSnapshot().state).toBe("recording");
  });

  it("supports Safari video/mp4 and retains the actual recorded MIME", async () => {
    FakeRecorder.isTypeSupported.mockImplementation(
      type => type === "video/mp4"
    );
    expect(selectRecordingMimeType("video")).toBe("video/mp4");
    const complete = vi.fn();
    await session.start("video", complete);
    session.stop();
    FakeRecorder.instances[0].finish();
    expect(complete.mock.calls[0][0].type).toBe("video/mp4");
  });

  it("uses the browser default MIME if probing is unavailable", async () => {
    vi.stubGlobal(
      "MediaRecorder",
      class extends FakeRecorder {
        static isTypeSupported = undefined;
      }
    );
    const complete = vi.fn();
    await session.start("audio", complete);
    session.stop();
    FakeRecorder.instances[0].finish();
    expect(complete.mock.calls[0][0].type).toBe("audio/mp4");
  });

  it("cleans up when recorder construction or startup fails", async () => {
    vi.stubGlobal(
      "MediaRecorder",
      class extends FakeRecorder {
        constructor(stream: MediaStream) {
          super(stream);
          throw new Error("codec unavailable");
        }
      }
    );
    expect(await session.start("audio")).toBe(false);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot().error).toContain("codec unavailable");
  });

  it("cleans up after recording errors and safely rejects empty data", async () => {
    await session.start("audio");
    FakeRecorder.instances[0].onerror?.();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(session.getSnapshot().state).toBe("error");
    const complete = vi.fn();
    await session.start("audio", complete);
    session.stop();
    FakeRecorder.instances[1].finish("");
    expect(session.getSnapshot().error).toContain("No recording data");
    expect(complete).not.toHaveBeenCalled();
  });

  it.each([
    ["NotAllowedError", "denied"],
    ["NotFoundError", "No microphone/camera"],
    ["NotReadableError", "in use"],
    ["OverconstrainedError", "settings"],
  ])("gives actionable errors for %s", async (name, message) => {
    getUserMedia.mockRejectedValue(
      Object.assign(new Error("device failed"), { name })
    );
    expect(await session.start("audio")).toBe(false);
    expect(session.getSnapshot().error).toContain(message);
  });

  it("explains insecure contexts and unsupported browsers before requesting devices", async () => {
    vi.stubGlobal("isSecureContext", false);
    expect(await session.start("audio")).toBe(false);
    expect(session.getSnapshot().error).toContain("HTTPS");
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {});
    expect(await session.start("audio")).toBe(false);
    expect(session.getSnapshot().error).toContain("not supported");
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
