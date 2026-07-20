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
}));

// Mock storage
vi.mock("./storage", () => ({
  storagePut: vi.fn().mockResolvedValue({
    key: "test-key",
    url: "/manus-storage/test-key",
  }),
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
