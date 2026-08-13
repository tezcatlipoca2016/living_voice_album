import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock the database module
vi.mock("./db", () => ({
  getProjectsByUserId: vi.fn().mockResolvedValue([
    {
      id: 1,
      userId: 1,
      title: "Grandma's Stories",
      recipientName: "Rosemary Johnson",
      status: "draft",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]),
  getProjectById: vi.fn().mockResolvedValue({
    id: 1,
    userId: 1,
    title: "Grandma's Stories",
    recipientName: "Rosemary Johnson",
    status: "draft",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  createProject: vi.fn().mockResolvedValue({
    id: 2,
    userId: 1,
    title: "New Book",
    recipientName: "Grandpa Joe",
    status: "draft",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  getChaptersByProjectId: vi.fn().mockResolvedValue([
    {
      id: 1,
      projectId: 1,
      slotNumber: 1,
      promptText: "What is your earliest childhood memory?",
      photoUrl: null,
      photoKey: null,
      mediaUrl: null,
      mediaKey: null,
      mediaType: null,
      durationSeconds: null,
      qrCodeUrl: null,
      qrCodeKey: null,
      status: "empty",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]),
  getChapterById: vi.fn().mockResolvedValue({
    id: 1,
    projectId: 1,
    slotNumber: 1,
    promptText: "What is your earliest childhood memory?",
    photoUrl: null,
    photoKey: null,
    mediaUrl: null,
    mediaKey: null,
    mediaType: null,
    durationSeconds: null,
    qrCodeUrl: null,
    qrCodeKey: null,
    transcript: "I remember playing in the garden with my grandmother. She taught me how to plant tomatoes.",
    transcriptLanguage: "en",
    chapterTitle: null,
    chapterSummary: null,
    status: "empty",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  createChapter: vi.fn().mockResolvedValue({
    id: 2,
    projectId: 1,
    slotNumber: 2,
    promptText: "Tell me about the house you grew up in.",
    photoUrl: null,
    photoKey: null,
    mediaUrl: null,
    mediaKey: null,
    mediaType: null,
    durationSeconds: null,
    qrCodeUrl: null,
    qrCodeKey: null,
    status: "empty",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  updateChapter: vi.fn().mockResolvedValue({
    id: 1,
    projectId: 1,
    slotNumber: 1,
    promptText: "What is your earliest childhood memory?",
    photoUrl: "/manus-storage/test-photo.jpg",
    photoKey: "test-photo.jpg",
    mediaUrl: null,
    mediaKey: null,
    mediaType: null,
    durationSeconds: null,
    qrCodeUrl: null,
    qrCodeKey: null,
    transcript: "I remember playing in the garden with my grandmother.",
    transcriptLanguage: "en",
    chapterTitle: "Garden Memories with Grandmother",
    chapterSummary: "A cherished memory of learning to plant tomatoes in the family garden.",
    status: "photo_only",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  getAllPrompts: vi.fn().mockResolvedValue([
    { id: 1, text: "What is your earliest childhood memory?", category: "Childhood", sortOrder: 1 },
    { id: 2, text: "Tell me about the house you grew up in.", category: "Childhood", sortOrder: 2 },
  ]),
  updateProject: vi.fn().mockResolvedValue({
    id: 1,
    userId: 1,
    title: "Updated Title",
    recipientName: "Rosemary Johnson",
    status: "recording",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  deleteProject: vi.fn().mockResolvedValue(undefined),
  deleteChapter: vi.fn().mockResolvedValue(undefined),
  getCustomPromptsByUserId: vi.fn().mockResolvedValue([
    {
      id: 1,
      userId: 1,
      text: "What was your favorite meal as a child?",
      category: "Custom",
      sortOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]),
  getCustomPromptById: vi.fn().mockResolvedValue({
    id: 2,
    userId: 1,
    text: "What did your father do for a living?",
    category: "Custom",
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  createCustomPrompt: vi.fn().mockResolvedValue({
    id: 2,
    userId: 1,
    text: "What did your father do for a living?",
    category: "Custom",
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  updateCustomPrompt: vi.fn().mockResolvedValue({
    id: 1,
    userId: 1,
    text: "Updated question text",
    category: "Family",
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  deleteCustomPrompt: vi.fn().mockResolvedValue(undefined),
  getBookPagesByProjectId: vi.fn().mockResolvedValue([
    { id: 1, projectId: 1, chapterId: null, pageNumber: 1, template: "classic", createdAt: new Date(), updatedAt: new Date() },
  ]),
  getBookPageById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, chapterId: null, pageNumber: 1, template: "classic", createdAt: new Date(), updatedAt: new Date() }),
  createBookPage: vi.fn().mockResolvedValue({ id: 2, projectId: 1, chapterId: null, pageNumber: 2, template: "classic", createdAt: new Date(), updatedAt: new Date() }),
  updateBookPage: vi.fn().mockResolvedValue({ id: 1, projectId: 1, chapterId: null, pageNumber: 1, template: "modern", createdAt: new Date(), updatedAt: new Date() }),
  deleteBookPage: vi.fn().mockResolvedValue(undefined),
  getPageElementsByPageId: vi.fn().mockResolvedValue([
    { id: 1, pageId: 1, type: "image", xPercent: 10, yPercent: 10, widthPercent: 40, heightPercent: 40, content: null, imageUrl: "/test.jpg", zIndex: 0, createdAt: new Date(), updatedAt: new Date() },
  ]),
  getPageElementById: vi.fn().mockResolvedValue({ id: 1, pageId: 1, type: "image", xPercent: 10, yPercent: 10, widthPercent: 40, heightPercent: 40, content: null, imageUrl: "/test.jpg", zIndex: 0, createdAt: new Date(), updatedAt: new Date() }),
  createPageElement: vi.fn().mockResolvedValue({ id: 2, pageId: 1, type: "text", xPercent: 15, yPercent: 15, widthPercent: 60, heightPercent: 30, content: "Hello", imageUrl: null, zIndex: 0, createdAt: new Date(), updatedAt: new Date() }),
  updatePageElement: vi.fn().mockResolvedValue({ id: 1, pageId: 1, type: "image", xPercent: 20, yPercent: 20, widthPercent: 50, heightPercent: 50, content: null, imageUrl: "/test.jpg", zIndex: 0, createdAt: new Date(), updatedAt: new Date() }),
  deletePageElement: vi.fn().mockResolvedValue(undefined),
  getMemoriesByProjectId: vi.fn().mockResolvedValue([
    {
      id: 1,
      projectId: 1,
      userId: 1,
      text: "I remember the zoo in 1997. We saw the elephants.",
      keywords: JSON.stringify(["zoo", "1997", "elephants", "childhood", "summer"]),
      sourceType: "written",
      sourceChapterId: null,
      createdAt: new Date(),
    },
  ]),
  createMemory: vi.fn().mockResolvedValue({
    id: 2,
    projectId: 1,
    userId: 1,
    text: "A new memory about soccer.",
    keywords: JSON.stringify(["soccer", "championship", "1998"]),
    sourceType: "written",
    sourceChapterId: null,
    createdAt: new Date(),
  }),
  getMemoryById: vi.fn().mockResolvedValue({
    id: 2,
    projectId: 1,
    userId: 1,
    text: "A new memory about soccer.",
    keywords: JSON.stringify(["soccer", "championship", "1998"]),
    sourceType: "written",
    sourceChapterId: null,
    createdAt: new Date(),
  }),
  updateMemory: vi.fn().mockResolvedValue({
    id: 1,
    projectId: 1,
    userId: 1,
    text: "I remember the zoo in 1997.",
    keywords: JSON.stringify(["zoo", "1997", "elephants"]),
    sourceType: "written",
    sourceChapterId: null,
    createdAt: new Date(),
  }),
  deleteMemory: vi.fn().mockResolvedValue(undefined),
  getMindMapNodesByProjectId: vi.fn().mockResolvedValue([
    {
      id: 1,
      projectId: 1,
      label: "Zoo in 1997",
      description: "A family trip to the zoo seeing elephants.",
      category: "Childhood",
      sourceType: "photo",
      sourceChapterId: 1,
      sourceMemoryId: null,
      miniShortRequested: false,
      xPercent: 50,
      yPercent: 30,
      createdAt: new Date(),
    },
  ]),
  createMindMapNode: vi.fn().mockResolvedValue({
    id: 2,
    projectId: 1,
    label: "1998 Pepsi Cup",
    description: "Soccer state championship.",
    category: "Sports",
    sourceType: "photo",
    sourceChapterId: 1,
    sourceMemoryId: null,
    miniShortRequested: false,
    xPercent: 70,
    yPercent: 40,
    createdAt: new Date(),
  }),
  getMindMapNodeById: vi.fn().mockResolvedValue({
    id: 2,
    projectId: 1,
    label: "1998 Pepsi Cup",
    description: "Soccer state championship.",
    category: "Sports",
    sourceType: "photo",
    sourceChapterId: 1,
    sourceMemoryId: null,
    miniShortRequested: false,
    xPercent: 70,
    yPercent: 40,
    createdAt: new Date(),
  }),
  updateMindMapNode: vi.fn().mockResolvedValue({
    id: 1,
    projectId: 1,
    label: "Zoo in 1997",
    description: "A family trip to the zoo seeing elephants.",
    category: "Childhood",
    sourceType: "photo",
    sourceChapterId: 1,
    sourceMemoryId: null,
    miniShortRequested: true,
    xPercent: 50,
    yPercent: 30,
    createdAt: new Date(),
  }),
  deleteMindMapNode: vi.fn().mockResolvedValue(undefined),
  getFamilyMembersByProjectId: vi.fn().mockResolvedValue([
    { id: 1, projectId: 1, name: "Grandma Rose", relationship: "Grandmother", color: "#8b2727", createdAt: new Date() },
  ]),
  getFamilyMemberById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, name: "Grandma Rose", relationship: "Grandmother", color: "#8b2727", createdAt: new Date() }),
  createFamilyMember: vi.fn().mockResolvedValue({ id: 2, projectId: 1, name: "Grandpa Joe", relationship: "Grandfather", color: "#316c66", createdAt: new Date() }),
  updateFamilyMember: vi.fn().mockResolvedValue({ id: 1, projectId: 1, name: "Rosemary", relationship: "Grandmother", color: "#8b2727", createdAt: new Date() }),
  deleteFamilyMember: vi.fn().mockResolvedValue(undefined),
  getChapterPersonTagsByChapterId: vi.fn().mockResolvedValue([]),
  getChapterTagsWithMembersByProjectId: vi.fn().mockResolvedValue([
    { id: 1, chapterId: 1, personId: 1, assetType: "both", createdAt: new Date(), person: { id: 1, projectId: 1, name: "Grandma Rose", relationship: "Grandmother", color: "#8b2727", createdAt: new Date() } },
  ]),
  createChapterPersonTag: vi.fn().mockResolvedValue({ id: 2, chapterId: 1, personId: 1, assetType: "media", createdAt: new Date() }),
  deleteChapterPersonTag: vi.fn().mockResolvedValue(undefined),
  getShareLinkById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, createdByUserId: 1, token: "private-family-share-token-1234567890", label: "For Aunt Marie", includeMemoryLane: true, expiresAt: null, revokedAt: null, createdAt: new Date() }),
  getShareLinksByProjectId: vi.fn().mockResolvedValue([
    { id: 1, projectId: 1, createdByUserId: 1, token: "private-family-share-token-1234567890", label: "For Aunt Marie", includeMemoryLane: true, expiresAt: null, revokedAt: null, createdAt: new Date() },
  ]),
  getShareLinkByToken: vi.fn().mockResolvedValue({ id: 1, projectId: 1, createdByUserId: 1, token: "private-family-share-token-1234567890", label: "For Aunt Marie", includeMemoryLane: true, expiresAt: null, revokedAt: null, createdAt: new Date() }),
  createShareLink: vi.fn().mockResolvedValue({ id: 2, projectId: 1, createdByUserId: 1, token: "new-private-family-share-token-123456", label: "For cousins", includeMemoryLane: true, expiresAt: null, revokedAt: null, createdAt: new Date() }),
  getShareLinkChapterIds: vi.fn().mockResolvedValue([1]),
  revokeShareLink: vi.fn().mockResolvedValue({ id: 1, projectId: 1, createdByUserId: 1, token: "private-family-share-token-1234567890", label: "For Aunt Marie", includeMemoryLane: true, expiresAt: null, revokedAt: new Date(), createdAt: new Date() }),
  getProjectForPublicShare: vi.fn().mockResolvedValue({ id: 1, userId: 1, title: "Grandma's Stories", recipientName: "Rosemary Johnson", status: "draft", createdAt: new Date(), updatedAt: new Date() }),
}));

// Mock storage
vi.mock("./storage", () => ({
  storagePut: vi.fn().mockResolvedValue({
    key: "test-key",
    url: "/manus-storage/test-key",
  }),
  storageGetSignedUrl: vi.fn().mockResolvedValue("https://signed.example.com/story.mp3"),
}));

// Mock qrcode
vi.mock("qrcode", () => ({
  default: {
    toString: vi.fn().mockResolvedValue("<svg>QR</svg>"),
  },
}));

// Mock voice transcription
vi.mock("./_core/voiceTranscription", () => ({
  transcribeAudio: vi.fn().mockResolvedValue({
    text: "This is a transcribed family story.",
    language: "en",
    duration: 30.5,
  }),
}));

// Mock LLM
vi.mock("./_core/llm", () => ({
  invokeLLM: vi.fn().mockImplementation(async (opts: { messages: Array<{ role: string; content: string }> }) => {
    const userMsg = opts.messages?.find(m => m.role === "user")?.content || "";
    if (userMsg.includes("chapter title and summary")) {
      return {
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: "Garden Memories with Grandmother",
                summary: "A cherished memory of learning to plant tomatoes in the family garden.",
              }),
            },
          },
        ],
      };
    }
    if (userMsg.includes("Generate one warm, specific interview question")) {
      return {
        choices: [
          {
            message: {
              content: "Tell me about the time you visited the zoo in 1997 — what do you remember most about that day?",
            },
          },
        ],
      };
    }
    return {
      choices: [
        {
          message: {
            content: JSON.stringify({
              questions: [
                { text: "What was it like growing up in rural Italy?", category: "Childhood" },
                { text: "Why did you decide to move to America in 1955?", category: "Immigration" },
              ],
            }),
          },
        },
      ],
    };
  }),
}));

function createAuthContext(): { ctx: TrpcContext } {
  const user = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: { host: "localhost:3000" },
    } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };

  return { ctx };
}

describe("prompts.list", () => {
  it("returns all prompts", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.prompts.list();
    expect(result).toHaveLength(2);
    expect(result[0].text).toBe("What is your earliest childhood memory?");
  });
});

describe("projects.list", () => {
  it("returns projects for the authenticated user", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.projects.list();
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Grandma's Stories");
  });
});

describe("projects.create", () => {
  it("creates a new project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.projects.create({
      title: "New Book",
      recipientName: "Grandpa Joe",
    });
    expect(result).toBeDefined();
    expect(result?.title).toBe("New Book");
  });
});

describe("chapters.list", () => {
  it("returns chapters for a project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.list({ projectId: 1 });
    expect(result).toHaveLength(1);
    expect(result[0].promptText).toBe("What is your earliest childhood memory?");
  });
});

describe("chapters.create", () => {
  it("creates a new chapter", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.create({
      projectId: 1,
      promptText: "Tell me about the house you grew up in.",
      slotNumber: 2,
    });
    expect(result).toBeDefined();
    expect(result?.slotNumber).toBe(2);
  });
});

describe("projects.update", () => {
  it("updates a project title and status", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.projects.update({
      id: 1,
      title: "Updated Title",
      status: "recording",
    });
    expect(result).toBeDefined();
    expect(result?.title).toBe("Updated Title");
  });
});

describe("projects.delete", () => {
  it("deletes a project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.projects.delete({ id: 1 });
    expect(result).toEqual({ success: true });
  });
});

describe("chapters.delete", () => {
  it("deletes a chapter", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.delete({ id: 1 });
    expect(result).toEqual({ success: true });
  });
});

describe("customPrompts.list", () => {
  it("returns custom prompts for the authenticated user", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.customPrompts.list();
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe("What was your favorite meal as a child?");
  });
});

describe("customPrompts.create", () => {
  it("creates a new custom prompt", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.customPrompts.create({
      text: "What did your father do for a living?",
    });
    expect(result).toBeDefined();
    expect(result?.text).toBe("What did your father do for a living?");
  });
});

describe("customPrompts.update", () => {
  it("updates a custom prompt", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.customPrompts.update({
      id: 1,
      text: "Updated question text",
      category: "Family",
    });
    expect(result).toBeDefined();
    expect(result?.text).toBe("Updated question text");
  });
});

describe("customPrompts.delete", () => {
  it("deletes a custom prompt", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.customPrompts.delete({ id: 1 });
    expect(result).toEqual({ success: true });
  });
});

describe("customPrompts.generate", () => {
  it("generates personalized interview questions from a life description", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.customPrompts.generate({
      description: "My grandmother grew up in rural Italy and moved to America in 1955.",
    });
    expect(result.questions).toHaveLength(2);
    expect(result.questions[0].text).toBe("What was it like growing up in rural Italy?");
    expect(result.questions[0].category).toBe("Childhood");
  });
});

describe("chapters.saveTranscript", () => {
  it("saves a live transcript to a chapter", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.saveTranscript({
      chapterId: 1,
      transcript: "This is my story about growing up in the countryside.",
    });
    expect(result).toBeDefined();
    expect(result?.id).toBe(1);
  });
});

describe("bookPages.list", () => {
  it("returns book pages for a project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.bookPages.list({ projectId: 1 });
    expect(result).toHaveLength(1);
    expect(result[0].pageNumber).toBe(1);
  });
});

describe("bookPages.create", () => {
  it("creates a new book page", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.bookPages.create({ projectId: 1, pageNumber: 2 });
    expect(result).toBeDefined();
    expect(result?.pageNumber).toBe(2);
  });
});

describe("pageElements.list", () => {
  it("returns elements for a page", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.pageElements.list({ pageId: 1 });
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("image");
  });
});

describe("pageElements.create", () => {
  it("creates a new page element", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.pageElements.create({
      pageId: 1,
      type: "text",
      content: "Hello world",
    });
    expect(result).toBeDefined();
    expect(result?.type).toBe("text");
  });
});

describe("pageElements.update", () => {
  it("updates a page element position and size", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.pageElements.update({
      id: 1,
      xPercent: 20,
      yPercent: 20,
      widthPercent: 50,
      heightPercent: 50,
    });
    expect(result).toBeDefined();
    expect(result?.xPercent).toBe(20);
    expect(result?.widthPercent).toBe(50);
  });
});

describe("pageElements.delete", () => {
  it("deletes a page element", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.pageElements.delete({ id: 1 });
    expect(result).toEqual({ success: true });
  });
});

describe("chapters.generateTitleSummary", () => {
  it("generates a chapter title and summary from a transcript", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.generateTitleSummary({ chapterId: 1 });
    expect(result).toBeDefined();
    expect(result?.chapterTitle).toBe("Garden Memories with Grandmother");
    expect(result?.chapterSummary).toBe("A cherished memory of learning to plant tomatoes in the family garden.");
  });
});

describe("memories.list", () => {
  it("returns memories for a project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.memories.list({ projectId: 1 });
    expect(result).toHaveLength(1);
    expect(result[0].text).toContain("zoo in 1997");
  });
});

describe("memories.create", () => {
  it("creates a memory with AI-extracted keywords", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.memories.create({
      projectId: 1,
      text: "I remember the 1998 Pepsi Cup soccer championship.",
    });
    expect(result.memory).toBeDefined();
    expect(result.memory.text).toContain("soccer");
    expect(result.keywords).toBeDefined();
  });
});

describe("memories.delete", () => {
  it("deletes a memory", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.memories.delete({ id: 1 });
    expect(result).toEqual({ success: true });
  });
});

describe("mindMap.list", () => {
  it("returns mind map nodes for a project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.mindMap.list({ projectId: 1 });
    expect(result).toHaveLength(1);
    expect(result[0].label).toBe("Zoo in 1997");
  });
});

describe("mindMap.updateNode", () => {
  it("updates a mind map node", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.mindMap.updateNode({
      id: 1,
      miniShortRequested: true,
    });
    expect(result).toBeDefined();
    expect(result?.miniShortRequested).toBe(true);
  });
});

describe("mindMap.deleteNode", () => {
  it("deletes a mind map node", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.mindMap.deleteNode({ id: 1 });
    expect(result).toEqual({ success: true });
  });
});

describe("wordCloud.get", () => {
  it("returns aggregated word cloud data", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.wordCloud.get({ projectId: 1 });
    expect(result.words).toBeDefined();
    expect(result.totalMemories).toBe(1);
    expect(result.totalNodes).toBe(1);
    // Check that keywords from memories appear in the word cloud
    const wordTexts = result.words.map(w => w.text);
    expect(wordTexts).toContain("zoo");
    expect(wordTexts).toContain("1997");
    expect(wordTexts).toContain("elephants");
    // Check that mind map node labels also appear (with higher weight)
    const zooWord = result.words.find(w => w.text === "zoo in 1997");
    expect(zooWord).toBeDefined();
    expect(zooWord?.count).toBeGreaterThanOrEqual(2);
  });
});

describe("wordCloud.generatePrompt", () => {
  it("generates an AI interview prompt from a keyword", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.wordCloud.generatePrompt({ projectId: 1, keyword: "zoo" });
    expect(result.prompt).toBeDefined();
    expect(result.keyword).toBe("zoo");
    expect(result.prompt).toContain("zoo");
  });
});

describe("familyMembers.create", () => {
  it("creates a reusable family-member tag for a project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.familyMembers.create({ projectId: 1, name: "Grandpa Joe", relationship: "Grandfather", color: "#316c66" });
    expect(result?.name).toBe("Grandpa Joe");
    expect(result?.projectId).toBe(1);
  });
});

describe("chapterTags.create", () => {
  it("assigns a person tag to a chapter recording", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapterTags.create({ chapterId: 1, personId: 1, assetType: "media" });
    expect(result?.chapterId).toBe(1);
    expect(result?.assetType).toBe("media");
  });
});

describe("shareLinks.create", () => {
  it("creates a revocable private link scoped to selected stories", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.shareLinks.create({ projectId: 1, chapterIds: [1], label: "For cousins", includeMemoryLane: true, expiresInDays: 30 });
    expect(result?.projectId).toBe(1);
    expect(result?.token).toContain("private-family-share-token");
  });
});

describe("shared.view", () => {
  it("returns only token-authorized stories and a read-only Memory Lane", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.shared.view({ token: "private-family-share-token-1234567890" });
    expect(result.project.title).toBe("Grandma's Stories");
    expect(result.stories).toHaveLength(1);
    expect(result.words.some(word => word.text === "zoo")).toBe(true);
  });
});
