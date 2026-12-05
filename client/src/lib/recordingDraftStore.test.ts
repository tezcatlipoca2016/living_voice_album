import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import type { RecordingDraftContext } from "./recordingDraftStore";

let store: typeof import("./recordingDraftStore");
const context: RecordingDraftContext = {
  ownerId: 17,
  projectId: 23,
  chapterId: 41,
  promptText: "A childhood memory",
  mediaType: "audio",
  source: "portal",
  keyword: "garden",
};

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  store = await import("./recordingDraftStore");
});

afterEach(() => vi.unstubAllGlobals());

async function append(
  id: string,
  sequence: number,
  text: string,
  ownerId = context.ownerId
) {
  await store.appendRecordingDraftChunk(
    id,
    ownerId,
    sequence,
    new Blob([text], { type: "audio/webm" }),
    sequence + 1
  );
}

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("living-voice-recording-drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function records(name: string) {
  const db = await database();
  return new Promise<any[]>((resolve, reject) => {
    const transaction = db.transaction(name, "readonly");
    const request = transaction.objectStore(name).getAll();
    transaction.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    transaction.onabort = () => reject(transaction.error);
  });
}

describe("on-device recording draft journal", () => {
  it("creates opaque IDs, snapshots context and hides empty preparations", async () => {
    const supplied = { ...context };
    const first = await store.createRecordingDraft(supplied);
    const second = await store.createRecordingDraft(context);
    supplied.promptText = "changed";
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[a-f0-9-]{32,48}$/i);
    expect(
      (await store.getRecordingDraft(first, context.ownerId))?.context
        .promptText
    ).toBe(context.promptText);
    expect(await store.listRecordingDrafts(context.ownerId)).toEqual([]);
  });

  it("stores each chronological chunk once, reconstructs in sequence order and keeps duration monotonic", async () => {
    const id = await store.createRecordingDraft(context);
    await Promise.all([
      append(id, 2, "C"),
      append(id, 0, "A"),
      append(id, 1, "B"),
      append(id, 1, "DUPLICATE"),
    ]);
    const draft = await store.getRecordingDraft(id, context.ownerId);
    expect(await draft?.blob.text()).toBe("ABC");
    expect(draft).toMatchObject({
      status: "recording",
      mimeType: "audio/webm",
      durationSeconds: 3,
    });
    const chunks = await records("chunks");
    expect(chunks).toHaveLength(3);
    expect(chunks.map(chunk => chunk.blob.size)).toEqual([1, 1, 1]);
    expect((await records("drafts"))[0]).not.toHaveProperty("blob");
    await store.finalizeRecordingDraft(id, context.ownerId, {
      durationSeconds: 8,
      mimeType: "audio/webm;codecs=opus",
    });
    const complete = (
      await store.listRecordingDrafts(context.ownerId, context.projectId)
    )[0];
    expect(complete).toMatchObject({
      status: "ready",
      durationSeconds: 8,
      mimeType: "audio/webm;codecs=opus",
    });
    expect(await complete.blob.text()).toBe("ABC");
  });

  it("reconstructs interrupted partial bytes after a fresh module load with no in-memory capture state", async () => {
    const id = await store.createRecordingDraft(context);
    store.setRecordingDraftActive(id, true);
    await append(id, 0, "first-second");
    expect(store.getActiveRecordingDraftIds().has(id)).toBe(true);
    vi.resetModules();
    const reloaded = await import("./recordingDraftStore");
    const draft = (await reloaded.listRecordingDrafts(context.ownerId))[0];
    expect(reloaded.getActiveRecordingDraftIds().size).toBe(0);
    expect(draft.status).toBe("recording");
    expect(await draft.blob.text()).toBe("first-second");
  });

  it("scopes every read and mutation to the owner, and filters project lists", async () => {
    const id = await store.createRecordingDraft(context);
    await append(id, 0, "private");
    const wrongOwner = 900;
    expect(await store.getRecordingDraft(id, wrongOwner)).toBeNull();
    expect(await store.listRecordingDrafts(wrongOwner)).toEqual([]);
    expect(await store.listRecordingDrafts(context.ownerId, 999)).toEqual([]);
    await append(id, 1, "intruder", wrongOwner);
    await store.updateRecordingDraftContext(id, wrongOwner, { chapterId: 999 });
    await store.finalizeRecordingDraft(id, wrongOwner, {
      durationSeconds: 999,
      mimeType: "video/mp4",
    });
    await store.markRecordingDraftSaved(id, wrongOwner);
    await store.deleteRecordingDraft(id, wrongOwner);
    const untouched = await store.getRecordingDraft(id, context.ownerId);
    expect(untouched).toMatchObject({
      status: "recording",
      durationSeconds: 1,
      context,
    });
    expect(await untouched?.blob.text()).toBe("private");
  });

  it("only allows chapter edits, retaining the snapshotted owner, project, prompt, and keyword", async () => {
    const id = await store.createRecordingDraft(context);
    await append(id, 0, "voice");
    await store.updateRecordingDraftContext(id, context.ownerId, {
      chapterId: 55,
      ownerId: 999,
      projectId: 888,
      promptText: "tamper",
    } as { chapterId: number });
    expect(
      (await store.getRecordingDraft(id, context.ownerId))?.context
    ).toEqual({ ...context, chapterId: 55 });
    await store.updateRecordingDraftContext(id, context.ownerId, {
      chapterId: undefined,
    });
    expect(
      (await store.getRecordingDraft(id, context.ownerId))?.context.chapterId
    ).toBeUndefined();
  });

  it("saved drafts free bytes, disappear from lists and cannot be revived by late writes/finalization", async () => {
    const id = await store.createRecordingDraft(context);
    await append(id, 0, "voice");
    await store.markRecordingDraftSaved(id, context.ownerId);
    await append(id, 1, "late");
    await store.finalizeRecordingDraft(id, context.ownerId, {
      durationSeconds: 2,
      mimeType: "audio/webm",
    });
    expect(await store.listRecordingDrafts(context.ownerId)).toEqual([]);
    expect((await store.getRecordingDraft(id, context.ownerId))?.status).toBe(
      "saved"
    );
    expect(await records("chunks")).toEqual([]);
  });

  it("deletes chunks atomically and late appends never recreate discarded drafts", async () => {
    const id = await store.createRecordingDraft(context);
    await append(id, 0, "a");
    await append(id, 1, "b");
    await store.deleteRecordingDraft(id, context.ownerId);
    await append(id, 2, "late");
    expect(await store.getRecordingDraft(id, context.ownerId)).toBeNull();
    expect(await records("chunks")).toEqual([]);
  });

  it("commits overlapping finalize/save/delete safely in transaction order", async () => {
    const id = await store.createRecordingDraft(context);
    await Promise.all([append(id, 0, "a"), append(id, 1, "b")]);
    await Promise.all([
      store.finalizeRecordingDraft(id, context.ownerId, {
        durationSeconds: 2,
        mimeType: "audio/webm",
      }),
      store.markRecordingDraftSaved(id, context.ownerId),
      append(id, 2, "late"),
    ]);
    expect((await store.getRecordingDraft(id, context.ownerId))?.status).toBe(
      "saved"
    );
    expect(await records("chunks")).toEqual([]);
  });

  it("does not emit blob-heavy recovery refreshes on active chunk commits", async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });
    const id = await store.createRecordingDraft(context);
    store.setRecordingDraftActive(id, true);
    dispatchEvent.mockClear();
    await append(id, 0, "a");
    await append(id, 1, "b");
    expect(dispatchEvent).not.toHaveBeenCalled();
    store.setRecordingDraftActive(id, false);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const copy = store.getActiveRecordingDraftIds();
    copy.add("fake");
    expect(store.getActiveRecordingDraftIds().has("fake")).toBe(false);
  });

  it("rejects unavailable IndexedDB instead of claiming a protected draft", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await expect(store.createRecordingDraft(context)).rejects.toThrow(
      "not available"
    );
    await expect(store.listRecordingDrafts(context.ownerId)).rejects.toThrow(
      "not available"
    );
  });

  it("surfaces transaction aborts, and atomic rollback leaves no partial metadata/chunk", async () => {
    const id = await store.createRecordingDraft(context);
    const db = await database();
    // Simulate quota/transaction failure while retaining real IndexedDB rollback semantics.
    const original = db.transaction.bind(db);
    const prototype = Object.getPrototypeOf(db);
    const spy = vi.spyOn(prototype, "transaction").mockImplementation(function (
      this: IDBDatabase,
      ...args: any[]
    ) {
      const transaction = original(args[0], args[1]);
      if (args[1] === "readwrite") queueMicrotask(() => transaction.abort());
      return transaction;
    });
    await expect(append(id, 0, "not committed")).rejects.toThrow("interrupted");
    spy.mockRestore();
    db.close();
    expect(
      (await store.getRecordingDraft(id, context.ownerId))?.blob.size
    ).toBe(0);
    expect(await records("chunks")).toEqual([]);
  });
});
