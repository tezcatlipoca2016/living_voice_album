import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { storagePut, storageGetSignedUrl } from "./storage";
import { transcribeAudio } from "./_core/voiceTranscription";
import { invokeLLM } from "./_core/llm";
import QRCode from "qrcode";
import { MAX_RECORDING_BYTES, MAX_RECORDING_DURATION_SECONDS, decodeRecording, fallbackKeywords } from "./recordingValidation";

const state = vi.hoisted(() => ({
  chapter: {} as Record<string, any>,
  memories: [] as Array<Record<string, any>>,
  nodes: [] as Array<Record<string, any>>,
}));

vi.mock("./db", async importOriginal => ({
  ...await importOriginal<typeof import("./db")>(),
  getProjectById: vi.fn(),
  getChapterById: vi.fn(),
  getChaptersByProjectId: vi.fn(),
  createChapter: vi.fn(),
  updateChapter: vi.fn(),
  deleteChapter: vi.fn(),
  getEntryUsageByUserId: vi.fn(),
  updateUserAccountStatus: vi.fn(),
  createMemory: vi.fn(),
  updateMemory: vi.fn(),
  getMemoryById: vi.fn(),
  getMemoriesByProjectId: vi.fn(),
  deleteMemory: vi.fn(),
  getMindMapNodeById: vi.fn(),
  getMindMapNodesByProjectId: vi.fn(),
  updateMindMapNode: vi.fn(),
  deleteMindMapNode: vi.fn(),
}));
vi.mock("./storage", () => ({ storagePut: vi.fn(), storageGetSignedUrl: vi.fn() }));
vi.mock("./_core/voiceTranscription", () => ({ transcribeAudio: vi.fn() }));
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("qrcode", () => ({ default: { toString: vi.fn() } }));

function caller(role: "user" | "admin" = "user", allowance = 10) {
  return appRouter.createCaller({
    user: { id: 1, openId: "owner", role, accountStatus: "trial", entryAllowance: allowance, name: "Family" },
    req: { protocol: "https", headers: { host: "album.example.com" } },
    res: {},
  } as TrpcContext);
}
const recording = (overrides: Record<string, unknown> = {}) => ({
  chapterId: 1,
  mediaData: Buffer.from("recorded media content").toString("base64"),
  mediaType: "audio" as const,
  contentType: "audio/webm",
  durationSeconds: 12,
  ...overrides,
});
const llmKeywords = (keywords: unknown) => ({ choices: [{ message: { content: JSON.stringify({ keywords }) } }] });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.chapter = {
    id: 1, projectId: 10, promptText: "Summer garden with Grandma", slotNumber: 1,
    mediaUrl: null, mediaKey: null, mediaType: null, photoUrl: null,
    transcript: null, transcriptLanguage: null, qrCodeUrl: null, qrCodeKey: null,
  };
  state.memories = [];
  state.nodes = [{ id: 1, projectId: 10, label: "Garden", category: "Family" }];
  vi.mocked(db.getProjectById).mockImplementation(async (id, userId) =>
    id === 10 && userId === 1 ? { id: 10, userId: 1 } as any : undefined);
  vi.mocked(db.getChapterById).mockImplementation(async id => id === state.chapter.id ? { ...state.chapter } as any : undefined);
  vi.mocked(db.getChaptersByProjectId).mockImplementation(async () => [{ ...state.chapter }] as any);
  vi.mocked(db.createChapter).mockImplementation(async input => ({ id: 2, ...input }) as any);
  vi.mocked(db.updateChapter).mockImplementation(async (_id, patch) => {
    Object.assign(state.chapter, patch);
    return { ...state.chapter } as any;
  });
  vi.mocked(db.getEntryUsageByUserId).mockImplementation(async () =>
    (state.chapter.mediaUrl ? 1 : 0) + state.memories.filter(memory => memory.sourceType === "written").length);
  vi.mocked(db.createMemory).mockImplementation(async input => {
    const memory = { id: state.memories.length + 1, ...input };
    state.memories.push(memory);
    return { ...memory } as any;
  });
  vi.mocked(db.updateMemory).mockImplementation(async (id, patch) => {
    const memory = state.memories.find(memory => memory.id === id);
    Object.assign(memory!, patch);
    return { ...memory } as any;
  });
  vi.mocked(db.getMemoryById).mockImplementation(async id => state.memories.find(memory => memory.id === id) as any);
  vi.mocked(db.getMemoriesByProjectId).mockImplementation(async () => state.memories as any);
  vi.mocked(db.getMindMapNodeById).mockImplementation(async id => state.nodes.find(node => node.id === id) as any);
  vi.mocked(db.getMindMapNodesByProjectId).mockImplementation(async () => state.nodes as any);
  vi.mocked(storagePut).mockImplementation(async key => ({ key, url: `/manus-storage/${key}` }));
  vi.mocked(storageGetSignedUrl).mockResolvedValue("https://storage.example.com/signed-media");
  vi.mocked(QRCode.toString).mockResolvedValue("<svg>qr</svg>");
  vi.mocked(transcribeAudio).mockResolvedValue({ text: "Grandma grew tomatoes in the summer garden.", language: "en" } as any);
  vi.mocked(invokeLLM).mockResolvedValue(llmKeywords(["Grandma", "garden"]) as any);
});
afterEach(() => vi.restoreAllMocks());

describe("recording payload validation", () => {
  it.each(["", " ", "%%%%", "aGVsbG8", "aGVsbG8===", "aG VsbG8=", "AA=A", "AB==", "data:audio/webm;base64,aGVsbG8="])("rejects malformed or empty base64 %j before storage or quota changes", async mediaData => {
    await expect(caller().chapters.uploadRecording(recording({ mediaData }))).rejects.toThrow();
    expect(storagePut).not.toHaveBeenCalled();
    expect(db.updateChapter).not.toHaveBeenCalled();
    expect(db.getEntryUsageByUserId).not.toHaveBeenCalled();
  });

  it("rejects encoded payloads beyond the limit without saving phantom media", async () => {
    const mediaData = "A".repeat(Math.ceil(MAX_RECORDING_BYTES / 3) * 4 + 4);
    await expect(caller().chapters.uploadRecording(recording({ mediaData }))).rejects.toThrow();
    expect(storagePut).not.toHaveBeenCalled();
    expect(db.updateChapter).not.toHaveBeenCalled();
  });

  it("checks decoded size even when encoded length matches the boundary", () => {
    const mediaData = Buffer.alloc(MAX_RECORDING_BYTES + 1).toString("base64");
    expect(() => decodeRecording({ ...recording(), mediaData })).toThrow(/oversized/);
  });

  it.each([0, -1, 1.5, NaN, Infinity, MAX_RECORDING_DURATION_SECONDS + 1])("rejects invalid duration %s", async durationSeconds => {
    await expect(caller().chapters.uploadRecording(recording({ durationSeconds }))).rejects.toThrow();
    expect(storagePut).not.toHaveBeenCalled();
    expect(db.updateChapter).not.toHaveBeenCalled();
  });

  it.each([
    ["audio", "audio/mp4", "m4a"],
    ["video", "video/mp4", "mp4"],
    ["audio", "audio/webm;codecs=opus", "webm"],
    ["video", "video/webm;codecs=vp9,opus", "webm"],
    ["audio", "audio/mpeg", "mp3"],
  ] as const)("uses MIME-matching extension for %s %s", async (mediaType, contentType, extension) => {
    const result = await caller().chapters.uploadRecording(recording({ mediaType, contentType }));
    expect(storagePut).toHaveBeenNthCalledWith(1,
      `projects/10/chapters/1/recording.${extension}`,
      Buffer.from("recorded media content"), contentType.split(";")[0]);
    expect(result.mediaUrl).toContain(`recording.${extension}`);
    expect(result.recordingSaved).toBe(true);
  });

  it.each([
    ["audio", "video/mp4"], ["video", "audio/mp4"], ["audio", "application/octet-stream"],
  ])("rejects unsupported or mismatched MIME %s %s", async (mediaType, contentType) => {
    await expect(caller().chapters.uploadRecording(recording({ mediaType, contentType }))).rejects.toThrow(/content type|mismatch/);
    expect(storagePut).not.toHaveBeenCalled();
  });

  it("allows an omitted duration without retaining an old recording duration", async () => {
    state.chapter.durationSeconds = 99;
    const input = recording();
    delete (input as Partial<typeof input>).durationSeconds;
    const result = await caller().chapters.uploadRecording(input);
    expect(result.durationSeconds).toBeNull();
  });
});

describe("durable upload and optional service outcomes", () => {
  it("does not persist a phantom recording when media storage fails", async () => {
    vi.mocked(storagePut).mockRejectedValueOnce(new Error("Media storage unavailable"));
    await expect(caller().chapters.uploadRecording(recording())).rejects.toThrow("Media storage unavailable");
    expect(db.updateChapter).not.toHaveBeenCalled();
    expect(state.chapter.mediaUrl).toBeNull();
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("reports DB save failures as failures rather than successful uploads", async () => {
    vi.mocked(db.updateChapter).mockRejectedValueOnce(new Error("Database write failed"));
    await expect(caller().chapters.uploadRecording(recording())).rejects.toThrow("Database write failed");
    expect(QRCode.toString).not.toHaveBeenCalled();
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("persists the media before QR generation, and reports QR errors without losing it", async () => {
    vi.mocked(QRCode.toString).mockImplementationOnce(async () => {
      expect(state.chapter.mediaUrl).toContain("recording.webm");
      throw new Error("QR unavailable");
    });
    const result = await caller().chapters.uploadRecording(recording());
    expect(result).toMatchObject({ recordingSaved: true, qrCodeStatus: "failed", qrCodeError: "QR unavailable", transcriptionStatus: "complete" });
    expect(result.mediaUrl).toContain("recording.webm");
  });

  it("tolerates QR storage failure and returns the final saved transcript", async () => {
    vi.mocked(storagePut).mockImplementation(async (key) => {
      if (key.endsWith(".svg")) throw new Error("QR storage failed");
      return { key, url: `/manus-storage/${key}` };
    });
    const result = await caller().chapters.uploadRecording(recording());
    expect(result.qrCodeStatus).toBe("failed");
    expect(result.transcript).toContain("tomatoes");
    expect(result.transcriptionStatus).toBe("complete");
    expect(result.qrCodeUrl).toBeNull();
  });

  it("reports returned transcription errors without rolling back the recording", async () => {
    vi.mocked(transcribeAudio).mockResolvedValueOnce({ error: "Transcription unavailable", code: "SERVICE_ERROR" });
    const result = await caller().chapters.uploadRecording(recording());
    expect(result).toMatchObject({ recordingSaved: true, transcriptionStatus: "failed", transcriptionError: "Transcription unavailable" });
    expect(state.chapter.mediaUrl).toBeTruthy();
    expect(state.chapter.transcript).toBeNull();
  });

  it("reports thrown transcription failures and never claims transcript success", async () => {
    vi.mocked(transcribeAudio).mockRejectedValueOnce(new Error("Network failed"));
    const result = await caller().chapters.uploadRecording(recording());
    expect(result.transcriptionStatus).toBe("failed");
    expect(result.transcriptionError).toBe("Network failed");
    expect(result.recordingSaved).toBe(true);
  });

  it("saves large recordings without calling the 16 MB transcription service", async () => {
    const result = await caller().chapters.uploadRecording(recording({ mediaData: Buffer.alloc(16 * 1024 * 1024 + 1).toString("base64") }));
    expect(result.recordingSaved).toBe(true);
    expect(result.transcriptionError).toContain("16 MB");
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("skips automatic transcription for video and clears a replaced transcript", async () => {
    Object.assign(state.chapter, { mediaUrl: "/old.webm", transcript: "Old transcript", transcriptLanguage: "en" });
    const result = await caller().chapters.uploadRecording(recording({ mediaType: "video", contentType: "video/mp4" }));
    expect(result.transcriptionStatus).toBe("not_requested");
    expect(result.transcript).toBeNull();
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("uses absolute storage URLs unmodified when generating QR codes", async () => {
    vi.mocked(storagePut).mockResolvedValueOnce({ key: "recording.m4a", url: "https://cdn.example.com/recording.m4a" });
    await caller().chapters.uploadRecording(recording({ contentType: "audio/mp4" }));
    expect(QRCode.toString).toHaveBeenCalledWith("https://cdn.example.com/recording.m4a", expect.anything());
  });

  it("transcribes using signed storage URLs and returns final persisted text", async () => {
    const result = await caller().chapters.uploadRecording(recording());
    expect(transcribeAudio).toHaveBeenCalledWith(expect.objectContaining({ audioUrl: "https://storage.example.com/signed-media" }));
    expect(result.transcript).toEqual(state.chapter.transcript);
    expect(result.transcriptionError).toBeNull();
  });
});

describe("explicit transcription retry", () => {
  it("uses an absolute legacy URL without prepending the app origin", async () => {
    state.chapter.mediaUrl = "https://cdn.example.com/story.m4a";
    const result = await caller().chapters.transcribe({ chapterId: 1 });
    expect(transcribeAudio).toHaveBeenCalledWith(expect.objectContaining({ audioUrl: state.chapter.mediaUrl }));
    expect(result.transcript).toContain("tomatoes");
  });

  it("uses a signed URL for stored media keys", async () => {
    Object.assign(state.chapter, { mediaUrl: "/manus-storage/story.m4a", mediaKey: "story.m4a" });
    await caller().chapters.transcribe({ chapterId: 1 });
    expect(storageGetSignedUrl).toHaveBeenCalledWith("story.m4a");
  });

  it("returns truthful transcription failures without changing the media or previous transcript", async () => {
    Object.assign(state.chapter, { mediaUrl: "/story.webm", transcript: "Existing text" });
    vi.mocked(transcribeAudio).mockResolvedValueOnce({ error: "No speech service", code: "SERVICE_ERROR" });
    await expect(caller().chapters.transcribe({ chapterId: 1 })).rejects.toThrow("No speech service");
    expect(state.chapter.mediaUrl).toBe("/story.webm");
    expect(state.chapter.transcript).toBe("Existing text");
    expect(db.updateChapter).not.toHaveBeenCalled();
  });

  it("rejects empty service output rather than clearing the transcript", async () => {
    state.chapter.mediaUrl = "/story.webm";
    vi.mocked(transcribeAudio).mockResolvedValueOnce({ text: " ", language: "en" } as any);
    await expect(caller().chapters.transcribe({ chapterId: 1 })).rejects.toThrow("no text");
    expect(db.updateChapter).not.toHaveBeenCalled();
  });

  it("rejects transcription of an empty chapter", async () => {
    await expect(caller().chapters.transcribe({ chapterId: 1 })).rejects.toThrow("No recording");
    expect(transcribeAudio).not.toHaveBeenCalled();
  });
});

describe("entry allowance semantics", () => {
  it("allows empty draft chapter creation at quota without consuming entries", async () => {
    vi.mocked(db.getEntryUsageByUserId).mockResolvedValue(10);
    expect(await caller().chapters.create({ projectId: 10, promptText: "Family picnic", slotNumber: 2 })).toBeDefined();
    expect(db.getEntryUsageByUserId).not.toHaveBeenCalled();
    expect(storagePut).not.toHaveBeenCalled();
  });

  it("blocks the first recording upload at quota", async () => {
    vi.mocked(db.getEntryUsageByUserId).mockResolvedValue(10);
    await expect(caller().chapters.uploadRecording(recording())).rejects.toThrow("used all 10");
    expect(storagePut).not.toHaveBeenCalled();
    expect(db.updateUserAccountStatus).toHaveBeenCalledWith(1, "upgrade_required");
  });

  it("allows replacing a recording when quota is exhausted", async () => {
    state.chapter.mediaUrl = "/previous.webm";
    vi.mocked(db.getEntryUsageByUserId).mockResolvedValue(10);
    const result = await caller().chapters.uploadRecording(recording());
    expect(result.recordingSaved).toBe(true);
    expect(db.getEntryUsageByUserId).not.toHaveBeenCalled();
  });

  it("counts the first recording once, then allows retry and blocks a new written memory", async () => {
    await caller("user", 1).chapters.uploadRecording(recording());
    expect(await db.getEntryUsageByUserId(1)).toBe(1);
    await caller("user", 1).chapters.uploadRecording(recording());
    expect(await db.getEntryUsageByUserId(1)).toBe(1);
    await expect(caller("user", 1).memories.create({ projectId: 10, text: "Another written story" })).rejects.toThrow("used all 1");
    expect(db.createMemory).not.toHaveBeenCalled();
  });

  it("counts written memories and blocks further entries", async () => {
    await caller("user", 1).memories.create({ projectId: 10, text: "Grandma's summer garden" });
    expect(await db.getEntryUsageByUserId(1)).toBe(1);
    await expect(caller("user", 1).memories.create({ projectId: 10, text: "Another story" })).rejects.toThrow("used all 1");
    expect(db.createMemory).toHaveBeenCalledTimes(1);
  });

  it("does not consume a second entry for a valid derived recording memory", async () => {
    Object.assign(state.chapter, { mediaUrl: "/story.webm", mediaType: "audio" });
    const result = await caller("user", 1).memories.create({ projectId: 10, text: "Extracted garden story", sourceType: "audio", sourceChapterId: 1 });
    expect(result.memory.sourceType).toBe("audio");
    expect(db.getEntryUsageByUserId).not.toHaveBeenCalled();
    expect(await db.getEntryUsageByUserId(1)).toBe(1);
  });

  it("rejects a forged derived source instead of bypassing written-entry counting", async () => {
    await expect(caller().memories.create({ projectId: 10, text: "Written story", sourceType: "audio" })).rejects.toThrow("Source chapter");
    await expect(caller().memories.create({ projectId: 10, text: "Written story", sourceType: "audio", sourceChapterId: 1 })).rejects.toThrow("matching recording");
    expect(db.createMemory).not.toHaveBeenCalled();
  });
});

describe("written-memory resilience", () => {
  it("saves first, then returns deterministic fallback when optional AI fails", async () => {
    vi.mocked(invokeLLM).mockImplementationOnce(async () => {
      expect(state.memories).toHaveLength(1);
      throw new Error("AI service offline");
    });
    const text = "Grandma grew tomatoes in the summer garden. Tomatoes filled our garden.";
    const result = await caller().memories.create({ projectId: 10, text });
    expect(result.keywordSource).toBe("fallback");
    expect(result.keywordError).toBe("AI service offline");
    expect(result.keywords).toEqual(fallbackKeywords(text));
    expect(result.keywords).toContain("tomatoes");
    expect(state.memories).toHaveLength(1);
    expect(JSON.parse(state.memories[0].keywords)).toEqual(result.keywords);
  });

  it.each(["not-json", '{"keywords":null}', '{"keywords":{"garden":2}}', '{"keywords":[null,42,{}," "]}'])("uses fallback for malformed AI output %s", async content => {
    vi.mocked(invokeLLM).mockResolvedValueOnce({ choices: [{ message: { content } }] } as any);
    const result = await caller().memories.create({ projectId: 10, text: "Grandma grew beautiful roses" });
    expect(result.keywordSource).toBe("fallback");
    expect(result.keywords).toContain("roses");
    expect(state.memories).toHaveLength(1);
  });

  it("uses validated AI keywords only after successfully persisting them", async () => {
    vi.mocked(invokeLLM).mockResolvedValueOnce(llmKeywords([" Garden ", null, "Garden", "Grandma"]) as any);
    const result = await caller().memories.create({ projectId: 10, text: "Grandma grew tomatoes" });
    expect(result.keywordSource).toBe("ai");
    expect(result.keywordError).toBeNull();
    expect(result.keywords).toEqual(["Garden", "Grandma"]);
    expect(JSON.parse(result.memory.keywords!)).toEqual(result.keywords);
  });

  it("retains the saved memory and fallback keywords if enrichment persistence fails", async () => {
    vi.mocked(db.updateMemory).mockRejectedValueOnce(new Error("Enrichment write failed"));
    const result = await caller().memories.create({ projectId: 10, text: "Grandma grew tomatoes" });
    expect(result.keywordSource).toBe("fallback");
    expect(result.keywordError).toContain("write failed");
    expect(state.memories).toHaveLength(1);
    expect(JSON.parse(state.memories[0].keywords)).toEqual(result.keywords);
  });

  it("does not invoke AI or claim success when initial memory persistence fails", async () => {
    vi.mocked(db.createMemory).mockRejectedValueOnce(new Error("Database offline"));
    await expect(caller().memories.create({ projectId: 10, text: "Grandma grew tomatoes" })).rejects.toThrow("Database offline");
    expect(invokeLLM).not.toHaveBeenCalled();
  });

  it("rejects whitespace-only written memories without consuming entries", async () => {
    await expect(caller().memories.create({ projectId: 10, text: "  \n " })).rejects.toThrow();
    expect(db.createMemory).not.toHaveBeenCalled();
    expect(db.getEntryUsageByUserId).not.toHaveBeenCalled();
  });
});

describe("ownership enforcement", () => {
  it.each(["upload", "transcribe", "delete", "saveTranscript", "metadata"])("rejects foreign chapter %s", async operation => {
    state.chapter.projectId = 99;
    const api = caller().chapters;
    const pending = operation === "upload" ? api.uploadRecording(recording())
      : operation === "transcribe" ? api.transcribe({ chapterId: 1 })
      : operation === "delete" ? api.delete({ id: 1 })
      : operation === "saveTranscript" ? api.saveTranscript({ chapterId: 1, transcript: "Forged text" })
      : api.updateStoryMetadata({ chapterId: 1, chapterTitle: "Forged title" } as any);
    await expect(pending).rejects.toThrow(/authorized/);
    expect(storagePut).not.toHaveBeenCalled();
    expect(db.updateChapter).not.toHaveBeenCalled();
    expect(db.deleteChapter).not.toHaveBeenCalled();
  });

  it("rejects foreign project draft and written-memory creation", async () => {
    await expect(caller().chapters.create({ projectId: 99, promptText: "New story", slotNumber: 1 })).rejects.toThrow("Project not found");
    await expect(caller().memories.create({ projectId: 99, text: "New story" })).rejects.toThrow("Project not found");
    expect(db.createChapter).not.toHaveBeenCalled();
    expect(db.createMemory).not.toHaveBeenCalled();
  });

  it("checks the project of a memory before deleting", async () => {
    state.memories.push({ id: 1, projectId: 99, userId: 2 });
    await expect(caller().memories.delete({ id: 1 })).rejects.toThrow("Not authorized");
    expect(db.deleteMemory).not.toHaveBeenCalled();
  });

  it("rejects a missing memory and allows an owned memory deletion", async () => {
    await expect(caller().memories.delete({ id: 1 })).rejects.toThrow("Memory not found");
    state.memories.push({ id: 1, projectId: 10, userId: 1 });
    expect(await caller().memories.delete({ id: 1 })).toEqual({ success: true });
    expect(db.deleteMemory).toHaveBeenCalledWith(1);
  });

  it.each(["update", "delete"])("checks ownership for mind map %s", async operation => {
    state.nodes[0].projectId = 99;
    const pending = operation === "update" ? caller().mindMap.updateNode({ id: 1, label: "Forged" }) : caller().mindMap.deleteNode({ id: 1 });
    await expect(pending).rejects.toThrow("Not authorized");
    expect(db.updateMindMapNode).not.toHaveBeenCalled();
    expect(db.deleteMindMapNode).not.toHaveBeenCalled();
  });

  it("rejects missing mind map nodes before mutating", async () => {
    await expect(caller().mindMap.updateNode({ id: 99, label: "Nope" })).rejects.toThrow("node not found");
    await expect(caller().mindMap.deleteNode({ id: 99 })).rejects.toThrow("node not found");
  });

  it("rejects cross-project memory source chapters and photo mind-map sources", async () => {
    state.chapter.projectId = 99;
    await expect(caller().memories.create({ projectId: 10, text: "Source story", sourceChapterId: 1 })).rejects.toThrow("Source chapter");
    await expect(caller().mindMap.generateFromPhoto({ projectId: 10, chapterId: 1, photoUrl: "/photo.jpg" })).rejects.toThrow("Chapter does not belong");
    expect(invokeLLM).not.toHaveBeenCalled();
    expect(db.createMemory).not.toHaveBeenCalled();
  });
});

describe("recording word cloud without source-memory duplication", () => {
  it("includes written photo stories without requiring a recording or duplicate memory", async () => {
    state.chapter.photoUrl = "/zoo.png";
    state.chapter.photoCaption = "Grandpa visited the giraffes at the zoo.";
    const result = await caller().wordCloud.get({ projectId: 10 });
    expect(result.words.some(word => word.text === "giraffes")).toBe(true);
    expect(result.totalRecordings).toBe(0);
    expect(result.totalMemories).toBe(0);
    expect(db.createMemory).not.toHaveBeenCalled();
  });
  it("includes metadata from saved recordings even without transcription, but not empty drafts", async () => {
    let result = await caller().wordCloud.get({ projectId: 10 });
    expect(result.totalRecordings).toBe(0);
    expect(result.words.some(word => word.text === "summer")).toBe(false);
    state.chapter.mediaUrl = "/story.webm";
    result = await caller().wordCloud.get({ projectId: 10 });
    expect(result.totalRecordings).toBe(1);
    expect(result.words.some(word => word.text === "summer")).toBe(true);
    expect(result.totalMemories).toBe(0);
    expect(db.createMemory).not.toHaveBeenCalled();
    expect(invokeLLM).not.toHaveBeenCalled();
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("sanitizes malformed stored keyword values and prototype-property words", async () => {
    state.memories = [
      { id: 1, text: "Summer roses", keywords: '[null,42,{},"garden","constructor","__proto__"]' },
      { id: 2, text: "Grandma baked bread", keywords: '"not an array"' },
      { id: 3, text: "Tomatoes ripened", keywords: '{broken' },
    ];
    const result = await caller().wordCloud.get({ projectId: 10 });
    expect(result.words).toContainEqual({ text: "constructor", count: 1 });
    expect(result.words).toContainEqual({ text: "__proto__", count: 1 });
    expect(result.words.some(word => word.text === "bread")).toBe(true);
    expect(result.words.every(word => Number.isFinite(word.count))).toBe(true);
  });
});
