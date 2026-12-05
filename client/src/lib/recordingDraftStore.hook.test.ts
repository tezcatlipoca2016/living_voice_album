import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import type { RecordingDraftContext } from "./recordingDraftStore";

// A minimal hook runner lets us test the actual hook without adding a DOM runtime.
const hooks = vi.hoisted(() => ({
  cells: [] as any[],
  cursor: 0,
  effects: [] as (() => void | (() => void))[],
  cleanups: [] as (() => void)[],
}));
vi.mock("react", () => ({
  useRef: (initial: any) => {
    const index = hooks.cursor++;
    return (hooks.cells[index] ??= { current: initial });
  },
  useState: (initial: any) => {
    const index = hooks.cursor++;
    if (!(index in hooks.cells))
      hooks.cells[index] = typeof initial === "function" ? initial() : initial;
    return [
      hooks.cells[index],
      (value: any) => {
        hooks.cells[index] =
          typeof value === "function" ? value(hooks.cells[index]) : value;
      },
    ];
  },
  useCallback: (callback: any) => {
    hooks.cursor++;
    return callback;
  },
  useEffect: (effect: any) => {
    const index = hooks.cursor++;
    if (!(index in hooks.cells)) {
      hooks.cells[index] = true;
      hooks.effects.push(effect);
    }
  },
}));

const context: RecordingDraftContext = {
  ownerId: 7,
  projectId: 8,
  chapterId: 9,
  promptText: "original prompt",
  mediaType: "audio",
  source: "memory",
};
class Recorder {
  static instances: Recorder[] = [];
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Recorder.instances.push(this);
  }
  start = vi.fn(() => {
    this.state = "recording";
  });
  stop = vi.fn(() => {
    this.state = "inactive";
  });
  chunk(text: string) {
    this.ondataavailable?.({ data: new Blob([text], { type: this.mimeType }) });
  }
  finish(text = "final") {
    this.state = "inactive";
    this.chunk(text);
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

let useMediaRecorder: typeof import("../hooks/useMediaRecorder").useMediaRecorder;
let store: typeof import("./recordingDraftStore");
let track: {
  stop: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};
let stream: MediaStream;
let getUserMedia: ReturnType<typeof vi.fn>;
let props: Parameters<typeof useMediaRecorder>[0];
function render() {
  hooks.cursor = 0;
  const result = useMediaRecorder(props);
  for (const effect of hooks.effects.splice(0)) {
    const cleanup = effect();
    if (cleanup) hooks.cleanups.push(cleanup);
  }
  return result;
}
function unmount() {
  hooks.cleanups.splice(0).forEach(cleanup => cleanup());
}
async function eventually(predicate: () => boolean | Promise<boolean>) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  throw new Error("Condition did not settle");
}

beforeEach(async () => {
  vi.resetModules();
  hooks.cells = [];
  hooks.cursor = 0;
  hooks.effects = [];
  hooks.cleanups = [];
  Recorder.instances = [];
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  vi.stubGlobal("MediaRecorder", Recorder);
  vi.stubGlobal("isSecureContext", true);
  track = {
    stop: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  stream = { getTracks: () => [track] } as unknown as MediaStream;
  getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  store = await import("./recordingDraftStore");
  ({ useMediaRecorder } = await import("../hooks/useMediaRecorder"));
  props = { mediaType: "audio", draftContext: { ...context } };
});
afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("recording hook draft lifecycle", () => {
  it("captures context at start and finalizes committed bytes before callback, then marks explicit server success", async () => {
    const observed: string[] = [];
    props.onRecordingComplete = async (blob, duration) => {
      const draft = await store.getRecordingDraft(
        render().activeDraftId!,
        context.ownerId
      );
      expect(draft?.status).toBe("ready");
      expect(draft?.durationSeconds).toBe(duration);
      observed.push(await draft!.blob.text(), await blob.text());
      await render().markDraftSaved();
    };
    const start = render().startRecording();
    props = {
      ...props,
      draftContext: { ...context, chapterId: 99, promptText: "new prompt" },
    };
    render();
    expect(await start).toBe(true);
    const id = render().activeDraftId!;
    expect(id).toBeTruthy();
    Recorder.instances[0].chunk("first-");
    render().stopRecording();
    Recorder.instances[0].finish();
    await eventually(() => render().state === "stopped");
    expect(observed).toEqual(["first-final", "first-final"]);
    const saved = await store.getRecordingDraft(id, context.ownerId);
    expect(saved?.context).toEqual(context);
    expect(saved?.status).toBe("saved");
    expect(saved?.blob.size).toBe(0);
    expect(await store.listRecordingDrafts(context.ownerId)).toEqual([]);
  });

  it("preserves committed and final available chunks on unmount without calling server completion", async () => {
    const complete = vi.fn();
    props.onRecordingComplete = complete;
    expect(await render().startRecording()).toBe(true);
    const id = render().activeDraftId!;
    Recorder.instances[0].chunk("before-");
    await eventually(
      async () =>
        (await store.getRecordingDraft(id, context.ownerId))?.blob.size === 7
    );
    unmount();
    Recorder.instances[0].finish("after");
    await eventually(
      async () =>
        (await store.getRecordingDraft(id, context.ownerId))?.blob.size === 12
    );
    expect(
      await (await store.getRecordingDraft(id, context.ownerId))?.blob.text()
    ).toBe("before-after");
    expect((await store.getRecordingDraft(id, context.ownerId))?.status).toBe(
      "recording"
    );
    expect(complete).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(store.getActiveRecordingDraftIds().has(id)).toBe(false);
  });

  it("reset keeps backups, while discard deletes even final data arriving later", async () => {
    await render().startRecording();
    const firstId = render().activeDraftId!;
    Recorder.instances[0].chunk("keep");
    await eventually(
      async () =>
        (await store.getRecordingDraft(firstId, context.ownerId))?.blob.size ===
        4
    );
    render().resetRecording();
    Recorder.instances[0].finish("me");
    await eventually(
      async () =>
        (await store.getRecordingDraft(firstId, context.ownerId))?.blob.size ===
        6
    );
    await render().startRecording();
    const secondId = render().activeDraftId!;
    Recorder.instances[1].chunk("discard");
    await render().discardDraft();
    Recorder.instances[1].finish("late");
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(await store.getRecordingDraft(secondId, context.ownerId)).toBeNull();
    expect(
      await (
        await store.getRecordingDraft(firstId, context.ownerId)
      )?.blob.text()
    ).toBe("keepme");
  });

  it("guards overlapping preparation and ignores stale create after reset", async () => {
    const api = render();
    const first = api.startRecording();
    expect(await api.startRecording()).toBe(false);
    api.resetRecording();
    expect(await first).toBe(false);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(render().activeDraftId).toBeNull();
    expect(await store.listRecordingDrafts(context.ownerId)).toEqual([]);
    expect(await render().startRecording()).toBe(true);
  });

  it("stops stale permission streams without cancelling a newer generation", async () => {
    const permission = deferred<MediaStream>();
    getUserMedia.mockReturnValueOnce(permission.promise);
    const first = render().startRecording();
    await eventually(() => getUserMedia.mock.calls.length === 1);
    render().resetRecording();
    expect(await render().startRecording()).toBe(true);
    const newId = render().activeDraftId;
    permission.resolve(stream);
    expect(await first).toBe(false);
    expect(render().activeDraftId).toBe(newId);
    expect(render().state).toBe("recording");
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("continues in-memory recording with actionable unavailable warning when IndexedDB cannot open", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const complete = vi.fn();
    props.onRecordingComplete = complete;
    expect(await render().startRecording()).toBe(true);
    expect(render().draftStatus).toBe("unavailable");
    expect(render().draftError).toContain("Keep this page open");
    Recorder.instances[0].finish();
    await eventually(() => complete.mock.calls.length === 1);
    expect(await complete.mock.calls[0][0].text()).toBe("final");
  });

  it("late confirmed save after reset clears only the old completing draft, never a new capture", async () => {
    const server = deferred<void>();
    const entered = vi.fn();
    props.onRecordingComplete = async () => {
      entered();
      await server.promise;
      await render().markDraftSaved();
    };
    await render().startRecording();
    const oldId = render().activeDraftId!;
    Recorder.instances[0].finish("old");
    await eventually(() => entered.mock.calls.length === 1);
    render().resetRecording();
    props.onRecordingComplete = undefined;
    await render().startRecording();
    const newId = render().activeDraftId!;
    Recorder.instances[1].chunk("new");
    server.resolve();
    await eventually(
      async () =>
        (await store.getRecordingDraft(oldId, context.ownerId))?.status ===
        "saved"
    );
    expect(render().activeDraftId).toBe(newId);
    expect(render().state).toBe("recording");
    const newDraft = await store.getRecordingDraft(newId, context.ownerId);
    expect(newDraft?.status).toBe("recording");
    expect(await newDraft?.blob.text()).toBe("new");
  });

  it("stop cancels a preparation still awaiting journal creation", async () => {
    const start = render().startRecording();
    render().stopRecording();
    expect(await start).toBe(false);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(render().activeDraftId).toBeNull();
    expect(render().draftStatus).toBe("idle");
    expect(await render().startRecording()).toBe(true);
  });

  it("continues server completion after finalization fails without claiming protected recovery", async () => {
    const complete = vi.fn();
    props.onRecordingComplete = complete;
    await render().startRecording();
    const id = render().activeDraftId!;
    Recorder.instances[0].chunk("partial");
    await eventually(() => render().draftStatus === "protected");
    vi.spyOn(store, "finalizeRecordingDraft").mockRejectedValueOnce(
      new Error("QuotaExceededError")
    );
    Recorder.instances[0].finish();
    await eventually(() => complete.mock.calls.length === 1);
    expect(render().draftStatus).toBe("unavailable");
    expect(render().draftError).toContain("free device space");
    expect((await store.getRecordingDraft(id, context.ownerId))?.status).toBe(
      "recording"
    );
    expect(await complete.mock.calls[0][0].text()).toBe("partialfinal");
  });

  it("retains a partial label after any missing chunk even if later chunks commit", async () => {
    await render().startRecording();
    const id = render().activeDraftId!;
    vi.spyOn(store, "appendRecordingDraftChunk").mockRejectedValueOnce(
      new Error("quota")
    );
    Recorder.instances[0].chunk("lost");
    await eventually(() => render().draftStatus === "unavailable");
    Recorder.instances[0].finish("available");
    await eventually(() => render().state === "stopped");
    expect(render().draftStatus).toBe("unavailable");
    const partial = await store.getRecordingDraft(id, context.ownerId);
    expect(partial?.status).toBe("recording");
    expect(await partial?.blob.text()).toBe("available");
  });
});
