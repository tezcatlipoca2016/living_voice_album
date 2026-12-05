import { describe, expect, it, vi } from "vitest";
import { recoverRecordingDraft } from "./recordingRecovery";
import type { RecordingDraft } from "./recordingDraftStore";

function setup(chapterId?: number) {
  const draft: RecordingDraft = {
    id: `draft-${Math.random()}`,
    context: {
      ownerId: 7,
      projectId: 12,
      chapterId,
      promptText: "What made that summer special?",
      mediaType: "audio",
      source: "memory",
    },
    createdAt: 1,
    updatedAt: 2,
    durationSeconds: 9,
    status: "ready",
    mimeType: "audio/webm",
    blob: new Blob(["recorded bytes"], { type: "audio/webm" }),
  };
  const services = {
    getDraft: vi.fn(async () => draft as RecordingDraft | null),
    listChapters: vi.fn(async () => [
      { id: 21, slotNumber: 3, mediaUrl: null as string | null },
    ]),
    createChapter: vi.fn(async () => ({ id: 22 })),
    updateContext: vi.fn(async () => undefined),
    upload: vi.fn(async () => ({ recordingSaved: true })),
    markSaved: vi.fn(async () => undefined),
    confirmReplace: vi.fn(async () => true),
  };
  return { draft, services };
}

describe("recording recovery", () => {
  it("rejects another account's draft before accessing a book", async () => {
    const { draft, services } = setup(21);
    await expect(recoverRecordingDraft(draft.id, 8, services)).rejects.toThrow(
      "this account"
    );
    expect(services.listChapters).not.toHaveBeenCalled();
    expect(services.markSaved).not.toHaveBeenCalled();
  });
  it("uploads to the original chapter and cleans up only after confirmation", async () => {
    const { draft, services } = setup(21);
    const result = await recoverRecordingDraft(draft.id, 7, services);
    expect(result.chapterId).toBe(21);
    expect(services.createChapter).not.toHaveBeenCalled();
    expect(services.upload).toHaveBeenCalledWith({
      chapterId: 21,
      blob: draft.blob,
      durationSeconds: 9,
      mediaType: "audio",
    });
    expect(services.upload.mock.invocationCallOrder[0]).toBeLessThan(
      services.markSaved.mock.invocationCallOrder[0]
    );
  });
  it("persists a newly created chapter before uploading, and reuses it after failure", async () => {
    const { draft, services } = setup();
    services.upload.mockRejectedValueOnce(new Error("offline"));
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "offline"
    );
    expect(services.updateContext).toHaveBeenCalledWith(draft.id, 7, {
      chapterId: 22,
    });
    expect(services.updateContext.mock.invocationCallOrder[0]).toBeLessThan(
      services.upload.mock.invocationCallOrder[0]
    );
    expect(services.markSaved).not.toHaveBeenCalled();
    services.listChapters.mockResolvedValue([
      { id: 22, slotNumber: 4, mediaUrl: null },
    ]);
    await recoverRecordingDraft(draft.id, 7, services);
    expect(services.createChapter).toHaveBeenCalledTimes(1);
    expect(services.upload).toHaveBeenLastCalledWith(
      expect.objectContaining({ chapterId: 22 })
    );
  });
  it("will not upload if chapter identity could not be backed up", async () => {
    const { draft, services } = setup();
    services.updateContext.mockRejectedValueOnce(new Error("disk full"));
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "disk full"
    );
    expect(services.upload).not.toHaveBeenCalled();
    expect(services.markSaved).not.toHaveBeenCalled();
  });
  it("does not overwrite a saved story without consent", async () => {
    const { draft, services } = setup(21);
    services.listChapters.mockResolvedValue([
      { id: 21, slotNumber: 3, mediaUrl: "/saved.webm" },
    ]);
    services.confirmReplace.mockResolvedValue(false);
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "cancelled"
    );
    expect(services.upload).not.toHaveBeenCalled();
    expect(services.markSaved).not.toHaveBeenCalled();
  });
  it("allows an intentional replacement after consent", async () => {
    const { draft, services } = setup(21);
    services.listChapters.mockResolvedValue([
      { id: 21, slotNumber: 3, mediaUrl: "/saved.webm" },
    ]);
    await recoverRecordingDraft(draft.id, 7, services);
    expect(services.confirmReplace).toHaveBeenCalledOnce();
    expect(services.upload).toHaveBeenCalledOnce();
  });
  it("keeps a local backup when server response does not confirm saving", async () => {
    const { draft, services } = setup(21);
    services.upload.mockResolvedValue({ recordingSaved: false });
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "did not confirm"
    );
    expect(services.markSaved).not.toHaveBeenCalled();
  });
  it("reports successful server saving truthfully if device cleanup fails", async () => {
    const { draft, services } = setup(21);
    services.markSaved.mockRejectedValueOnce(new Error("storage denied"));
    const result = await recoverRecordingDraft(draft.id, 7, services);
    expect(result.cleanupWarning).toContain("saved to the book");
    expect(result.chapterId).toBe(21);
  });
  it("keeps a recording whose original entry was removed", async () => {
    const { draft, services } = setup(999);
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "no longer"
    );
    expect(services.createChapter).not.toHaveBeenCalled();
    expect(services.markSaved).not.toHaveBeenCalled();
  });
  it("coalesces simultaneous save clicks into one upload", async () => {
    const { draft, services } = setup(21);
    await Promise.all([
      recoverRecordingDraft(draft.id, 7, services),
      recoverRecordingDraft(draft.id, 7, services),
    ]);
    expect(services.upload).toHaveBeenCalledOnce();
  });
  it("never reuploads a draft already marked saved", async () => {
    const { draft, services } = setup(21);
    draft.status = "saved";
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "already saved"
    );
    expect(services.upload).not.toHaveBeenCalled();
  });
  it("rejects empty recovered media without creating an entry", async () => {
    const { draft, services } = setup();
    draft.blob = new Blob([]);
    await expect(recoverRecordingDraft(draft.id, 7, services)).rejects.toThrow(
      "no audio"
    );
    expect(services.createChapter).not.toHaveBeenCalled();
  });
});
