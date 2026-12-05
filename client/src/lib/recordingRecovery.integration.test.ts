import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { webcrypto } from "node:crypto";
import { recoverRecordingDraft } from "./recordingRecovery";

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  vi.stubGlobal("crypto", webcrypto);
});
afterEach(() => vi.unstubAllGlobals());

async function fixture() {
  const store = await import("./recordingDraftStore");
  const id = await store.createRecordingDraft({
    ownerId: 7,
    projectId: 12,
    promptText: "Tell us about home",
    mediaType: "audio",
    source: "memory",
    keyword: "Home",
  });
  await store.appendRecordingDraftChunk(
    id,
    7,
    0,
    new Blob(["first "], { type: "audio/webm" }),
    1
  );
  await store.appendRecordingDraftChunk(
    id,
    7,
    1,
    new Blob(["second"], { type: "audio/webm" }),
    2
  );
  const chapters: Array<{
    id: number;
    slotNumber: number;
    mediaUrl: string | null;
  }> = [];
  const services = {
    getDraft: store.getRecordingDraft,
    listChapters: vi.fn(async () => chapters),
    createChapter: vi.fn(async () => {
      const chapter = { id: 91, slotNumber: 1, mediaUrl: null };
      chapters.push(chapter);
      return chapter;
    }),
    updateContext: store.updateRecordingDraftContext,
    upload: vi.fn(async (_recording: { blob: Blob; chapterId: number }) => ({
      recordingSaved: true,
    })),
    markSaved: store.markRecordingDraftSaved,
  };
  return { store, id, services };
}

describe("IndexedDB to book recovery integration", () => {
  it("recovers committed parts of an interrupted capture and removes bytes only after server save", async () => {
    const { store, id, services } = await fixture();
    const drafts = await store.listRecordingDrafts(7, 12);
    expect(drafts[0].status).toBe("recording");
    expect(await drafts[0].blob.text()).toBe("first second");
    await recoverRecordingDraft(id, 7, services);
    const uploaded = services.upload.mock.calls[0][0] as unknown as {
      blob: Blob;
      chapterId: number;
    };
    expect(await uploaded.blob.text()).toBe("first second");
    expect(uploaded.chapterId).toBe(91);
    expect(await store.listRecordingDrafts(7, 12)).toEqual([]);
    expect((await store.getRecordingDraft(id, 7))?.status).toBe("saved");
  });
  it("retains bytes and the retry chapter across a failed upload and a new IndexedDB read", async () => {
    const { store, id, services } = await fixture();
    services.upload.mockRejectedValueOnce(new Error("connection lost"));
    await expect(recoverRecordingDraft(id, 7, services)).rejects.toThrow(
      "connection lost"
    );
    const recoveredAfterReload = await store.getRecordingDraft(id, 7);
    expect(recoveredAfterReload?.context.chapterId).toBe(91);
    expect(await recoveredAfterReload?.blob.text()).toBe("first second");
    const retryServices = { ...services, getDraft: store.getRecordingDraft };
    await recoverRecordingDraft(id, 7, retryServices);
    expect(services.createChapter).toHaveBeenCalledOnce();
    expect(services.upload).toHaveBeenCalledTimes(2);
    expect(await store.listRecordingDrafts(7, 12)).toEqual([]);
  });
  it("will not expose or save that local recording under another signed-in account", async () => {
    const { store, id, services } = await fixture();
    expect(await store.listRecordingDrafts(8, 12)).toEqual([]);
    await expect(recoverRecordingDraft(id, 8, services)).rejects.toThrow(
      "this account"
    );
    expect(services.upload).not.toHaveBeenCalled();
    expect(await store.listRecordingDrafts(7, 12)).toHaveLength(1);
  });
});
