import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { storagePut } from "./storage";

vi.mock("./db", async original => ({
  ...(await original<typeof import("./db")>()),
  getProjectById: vi.fn(),
  getChapterById: vi.fn(),
  updateChapter: vi.fn(),
}));
vi.mock("./storage", () => ({
  storagePut: vi.fn(),
  storageGetSignedUrl: vi.fn(),
}));
const chapter = {
  id: 12,
  projectId: 7,
  photoUrl: "/photo.png",
  photoCaption: null,
  transcript: "Already recorded family story",
  mediaUrl: "/recording.webm",
};
const caller = () =>
  appRouter.createCaller({
    user: { id: 5, role: "user" },
    req: {},
    res: {},
  } as TrpcContext);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getChapterById).mockResolvedValue({ ...chapter } as any);
  vi.mocked(db.getProjectById).mockResolvedValue({ id: 7, userId: 5 } as any);
  vi.mocked(db.updateChapter).mockImplementation(
    async (_id, patch) => ({ ...chapter, ...patch }) as any
  );
  vi.mocked(storagePut).mockResolvedValue({
    key: "photo.png",
    url: "/saved-photo.png",
  });
});

describe("photo-story persistence routes", () => {
  it.each([
    ["image/webp", "webp"],
    ["image/gif", "gif"],
  ])(
    "keeps the correct storage extension for %s",
    async (contentType, extension) => {
      await caller().chapters.updatePhoto({
        chapterId: 12,
        photoData: "cGhvdG8=",
        contentType,
      });
      expect(storagePut).toHaveBeenCalledWith(
        `projects/7/chapters/12/photo.${extension}`,
        expect.any(Buffer),
        contentType
      );
    }
  );
  it("persists typed photo text without changing the saved audio transcript", async () => {
    const saved = await caller().chapters.updateStoryMetadata({
      chapterId: 12,
      photoCaption: "Grandpa at the zoo, 1997.",
    });
    expect(saved?.photoCaption).toBe("Grandpa at the zoo, 1997.");
    expect(saved?.transcript).toBe("Already recorded family story");
    expect(db.updateChapter).toHaveBeenCalledWith(
      12,
      expect.not.objectContaining({ transcript: expect.anything() })
    );
  });
  it("refuses written-story updates in another family's book", async () => {
    vi.mocked(db.getProjectById).mockResolvedValueOnce(undefined);
    await expect(
      caller().chapters.updateStoryMetadata({
        chapterId: 12,
        photoCaption: "Not mine",
      })
    ).rejects.toThrow("Not authorized");
    expect(db.updateChapter).not.toHaveBeenCalled();
  });
  it("refuses image writes in another family's book before touching storage", async () => {
    vi.mocked(db.getProjectById).mockResolvedValueOnce(undefined);
    await expect(
      caller().chapters.updatePhoto({
        chapterId: 12,
        photoData: "cGhvdG8=",
        contentType: "image/png",
      })
    ).rejects.toThrow("Not authorized");
    expect(storagePut).not.toHaveBeenCalled();
  });
  it("uploads to the selected image's chapter and preserves its other story fields", async () => {
    const saved = await caller().chapters.updatePhoto({
      chapterId: 12,
      photoData: "cGhvdG8=",
      contentType: "image/png",
    });
    expect(storagePut).toHaveBeenCalledWith(
      "projects/7/chapters/12/photo.png",
      expect.any(Buffer),
      "image/png"
    );
    expect(saved?.id).toBe(12);
    expect(saved?.transcript).toBe("Already recorded family story");
    expect(saved?.photoUrl).toBe("/saved-photo.png");
  });
});
