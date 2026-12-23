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
      coverTheme: "heritage",
      dedicationTitle: null,
      dedicationText: null,
      printReviewAcknowledged: false,
      privacyMode: "private",
      privateSharingEnabled: true,
      backupReminderDays: 30,
      lastBackupAt: null,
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
    coverTheme: "heritage",
    dedicationTitle: null,
    dedicationText: null,
    printReviewAcknowledged: false,
    privacyMode: "invite_only",
    privateSharingEnabled: true,
    backupReminderDays: 30,
    lastBackupAt: null,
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
      transcript: "I remember playing in the garden with Aunt Marie, Uncle Joe, and my grandmother. Uncle Joe always brought tomato seeds.",
      transcriptLanguage: "en",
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
    photoCaption: null,
    storyLocation: null,
    storyYear: null,
    storyDateLabel: null,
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
    photoCaption: "Rosemary in the family garden.",
    storyLocation: "Chicago, Illinois",
    storyYear: 1962,
    storyDateLabel: "Summer 1962",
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
  reorderChapters: vi.fn().mockResolvedValue([{ id: 1, projectId: 1, slotNumber: 1 }]),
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
  getProjectForPublicShare: vi.fn().mockResolvedValue({ id: 1, userId: 1, title: "Grandma's Stories", recipientName: "Rosemary Johnson", status: "draft", privacyMode: "invite_only", privateSharingEnabled: true, createdAt: new Date(), updatedAt: new Date() }),
  getTimelineEntriesByProjectId: vi.fn().mockResolvedValue([{ id: 1, projectId: 1, chapterId: 1, title: "Garden summers", dateLabel: "Summer 1962", year: 1962, description: "Planting tomatoes together.", sourceType: "chapter", sortOrder: 0, createdAt: new Date(), updatedAt: new Date() }]),
  getTimelineEntryById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, chapterId: 1, title: "Garden summers", dateLabel: "Summer 1962", year: 1962, description: "Planting tomatoes together.", sourceType: "chapter", sortOrder: 0, createdAt: new Date(), updatedAt: new Date() }),
  createTimelineEntry: vi.fn().mockResolvedValue({ id: 2, projectId: 1, chapterId: null, title: "Pepsi Cup", dateLabel: "Fall 1998", year: 1998, description: "A championship year.", sourceType: "manual", sortOrder: 0, createdAt: new Date(), updatedAt: new Date() }),
  updateTimelineEntry: vi.fn().mockResolvedValue({ id: 1, projectId: 1, title: "Garden summers", dateLabel: "Summer 1962", year: 1962, description: "Updated", sourceType: "chapter", sortOrder: 0, createdAt: new Date(), updatedAt: new Date() }),
  deleteTimelineEntry: vi.fn().mockResolvedValue(undefined),
  getCollaboratorsByProjectId: vi.fn().mockResolvedValue([{ id: 1, projectId: 1, name: "Aunt Marie", email: "marie@example.com", role: "contributor", status: "invited", createdAt: new Date() }]),
  getCollaboratorById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, name: "Aunt Marie", email: "marie@example.com", role: "contributor", status: "invited", createdAt: new Date() }),
  createCollaborator: vi.fn().mockResolvedValue({ id: 2, projectId: 1, name: "Uncle Joe", email: null, role: "viewer", status: "invited", createdAt: new Date() }),
  updateCollaborator: vi.fn().mockResolvedValue({ id: 1, projectId: 1, name: "Aunt Marie", email: "marie@example.com", role: "editor", status: "active", createdAt: new Date() }),
  deleteCollaborator: vi.fn().mockResolvedValue(undefined),
  getContributionRequestsByProjectId: vi.fn().mockResolvedValue([{ id: 1, projectId: 1, collaboratorId: 1, subject: "Share a soccer photo", instructions: "Tell us who is in it.", dueLabel: "Sunday", status: "open", createdAt: new Date(), updatedAt: new Date() }]),
  getContributionRequestById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, collaboratorId: 1, subject: "Share a soccer photo", instructions: "Tell us who is in it.", dueLabel: "Sunday", status: "open", createdAt: new Date(), updatedAt: new Date() }),
  createContributionRequest: vi.fn().mockResolvedValue({ id: 2, projectId: 1, collaboratorId: null, subject: "Find a zoo photo", instructions: null, dueLabel: null, status: "open", createdAt: new Date(), updatedAt: new Date() }),
  updateContributionRequest: vi.fn().mockResolvedValue({ id: 1, projectId: 1, collaboratorId: 1, subject: "Share a soccer photo", instructions: "Tell us who is in it.", dueLabel: "Sunday", status: "complete", createdAt: new Date(), updatedAt: new Date() }),
  deleteContributionRequest: vi.fn().mockResolvedValue(undefined),
  getStoryReactionsByProjectId: vi.fn().mockResolvedValue([{ id: 1, projectId: 1, chapterId: 1, authorName: "Aunt Marie", reaction: "heart", message: "I love this memory.", createdAt: new Date() }]),
  getStoryReactionById: vi.fn().mockResolvedValue({ id: 1, projectId: 1, chapterId: 1, authorName: "Aunt Marie", reaction: "heart", message: "I love this memory.", createdAt: new Date() }),
  createStoryReaction: vi.fn().mockResolvedValue({ id: 2, projectId: 1, chapterId: 1, authorName: "Test User", reaction: "thanks", message: "Thank you for sharing.", createdAt: new Date() }),
  deleteStoryReaction: vi.fn().mockResolvedValue(undefined),
  getProjectActivityByProjectId: vi.fn().mockResolvedValue([{ id: 1, projectId: 1, actorName: "Test User", eventType: "project_created", description: "Created this legacy book project", createdAt: new Date() }]),
  recordProjectActivity: vi.fn().mockResolvedValue({ id: 2, projectId: 1, actorName: "Test User", eventType: "project_updated", description: "Updated project settings", createdAt: new Date() }),
  getUserByEmail: vi.fn(),
  createTrialUser: vi.fn().mockResolvedValue({ id: 2, openId: "trial_test-user", name: "Test family", email: "family@example.com", loginMethod: "password_trial", role: "user", passwordHash: "salt:hash", trialStartedAt: new Date(), trialEndsAt: null, accountStatus: "trial", entryAllowance: 10, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }),
  updateUserAccountStatus: vi.fn().mockResolvedValue(undefined),
  updateUserLastSignedIn: vi.fn().mockResolvedValue(undefined),
  getUserById: vi.fn().mockResolvedValue({ id: 2, openId: "trial_test-user", name: "Test family", email: "family@example.com", loginMethod: "password_trial", role: "user", accountStatus: "trial", entryAllowance: 10 }),
  getEntryUsageByUserId: vi.fn().mockResolvedValue(0),
  getPasswordTrialAccounts: vi.fn().mockResolvedValue([{ id: 2, name: "Test family", email: "family@example.com", accountStatus: "trial", entryAllowance: 10, createdAt: new Date(), lastSignedIn: new Date() }]),
  activateUserEntryPlan: vi.fn().mockResolvedValue({ id: 2, accountStatus: "active", entryAllowance: 50 }),
  getPendingUpgradeRequestByUserId: vi.fn().mockResolvedValue(undefined),
  createUpgradeRequest: vi.fn().mockResolvedValue({ id: 1, userId: 1, planCode: "legacy_50", amountCents: 5000, status: "requested", createdAt: new Date(), updatedAt: new Date() }),
  createFamilySponsors: vi.fn().mockResolvedValue(undefined),
  getFamilySponsorsByUserId: vi.fn().mockResolvedValue([]),
  getFamilySponsorById: vi.fn().mockResolvedValue(undefined),
  getFamilySponsorByToken: vi.fn().mockResolvedValue(undefined),
  getAllFamilySponsors: vi.fn().mockResolvedValue([]),
  updateFamilySponsor: vi.fn().mockResolvedValue(undefined),
  setFamilySponsorStatus: vi.fn().mockResolvedValue(undefined),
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

vi.mock("./_core/sdk", () => ({ sdk: { createSessionToken: vi.fn().mockResolvedValue("trial-session-token") } }));
vi.mock("./passwords", () => ({ hashPassword: vi.fn().mockResolvedValue("salt:hash"), verifyPassword: vi.fn().mockResolvedValue(true) }));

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
    if (userMsg.includes("Return four distinct, concise follow-up questions")) {
      return { choices: [{ message: { content: JSON.stringify({ questions: ["What did the garden smell like in summer?", "Who else shared those afternoons?", "What did your grandmother say while teaching you?", "Do you still grow tomatoes today?"] }) } }] };
    }
    if (userMsg.includes("Suggest up to 6 people to invite")) {
      return { choices: [{ message: { content: JSON.stringify({ suggestions: [{ name: "Uncle Joe", relationshipHint: "Named as a family member", reason: "He is explicitly mentioned in the garden story.", suggestedRole: "contributor" }] }) } }] };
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

function createAuthContext(role: "user" | "admin" = "user"): { ctx: TrpcContext } {
  const user = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role,
    passwordHash: null,
    trialStartedAt: new Date(),
    trialEndsAt: null,
    accountStatus: "trial" as const,
    entryAllowance: 10,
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
    res: { cookie: vi.fn() } as TrpcContext["res"],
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

describe("chapters.generateFollowUps", () => {
  it("creates four tailored questions from a completed transcript", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.generateFollowUps({ chapterId: 1 });
    expect(result.questions).toHaveLength(4);
    expect(result.questions[0]).toContain("garden");
  });
});

describe("chapters.updateStoryMetadata", () => {
  it("persists the caption, place, and date context for a story", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.updateStoryMetadata({ chapterId: 1, photoCaption: "In the garden", storyLocation: "Chicago", storyYear: 1962, storyDateLabel: "Summer 1962" });
    expect(result?.storyYear).toBe(1962);
    expect(result?.photoCaption).toContain("garden");
  });
});

describe("timeline.create", () => {
  it("creates a project timeline moment tied to a family milestone", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.timeline.create({ projectId: 1, title: "Pepsi Cup", year: 1998, dateLabel: "Fall 1998", description: "A championship year." });
    expect(result?.title).toBe("Pepsi Cup");
    expect(result?.year).toBe(1998);
  });
});

describe("chapters.reorder", () => {
  it("accepts a complete, project-scoped chapter order", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.chapters.reorder({ projectId: 1, chapterIds: [1] });
    expect(result).toHaveLength(1);
  });
});

describe("collaborators.create", () => {
  it("adds a family contributor with a scoped role", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.collaborators.create({ projectId: 1, name: "Uncle Joe", role: "viewer" });
    expect(result?.name).toBe("Uncle Joe");
    expect(result?.role).toBe("viewer");
  });
});

describe("contributionRequests.create", () => {
  it("creates a private, focused family contribution request", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.contributionRequests.create({ projectId: 1, subject: "Find a zoo photo" });
    expect(result?.subject).toBe("Find a zoo photo");
    expect(result?.status).toBe("open");
  });
});

describe("reactions.create", () => {
  it("adds a private reaction to a chapter", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.reactions.create({ projectId: 1, chapterId: 1, reaction: "thanks", message: "Thank you for sharing." });
    expect(result?.reaction).toBe("thanks");
    expect(result?.message).toContain("Thank you");
  });
});

describe("reliability.markBackup", () => {
  it("records an offline backup acknowledgement for the project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.reliability.markBackup({ projectId: 1 });
    expect(result?.id).toBe(1);
  });
});

describe("timeline management", () => {
  it("lists, updates, and deletes private timeline entries", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    expect(await caller.timeline.list({ projectId: 1 })).toHaveLength(1);
    expect((await caller.timeline.update({ id: 1, description: "Updated" }))?.description).toBe("Updated");
    expect(await caller.timeline.delete({ id: 1 })).toEqual({ success: true });
  });
});

describe("collaborator management", () => {
  it("lists, updates, and deletes a collaborator scoped to the project", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    expect(await caller.collaborators.list({ projectId: 1 })).toHaveLength(1);
    expect((await caller.collaborators.update({ id: 1, role: "editor", status: "active" }))?.role).toBe("editor");
    expect(await caller.collaborators.delete({ id: 1 })).toEqual({ success: true });
  });
});

describe("contribution request management", () => {
  it("lists, updates, and deletes a private contribution request", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    expect(await caller.contributionRequests.list({ projectId: 1 })).toHaveLength(1);
    expect((await caller.contributionRequests.update({ id: 1, status: "complete" }))?.status).toBe("complete");
    expect(await caller.contributionRequests.delete({ id: 1 })).toEqual({ success: true });
  });
});

describe("private reactions", () => {
  it("lists and removes an owner-only story reaction", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    expect(await caller.reactions.list({ projectId: 1 })).toHaveLength(1);
    expect(await caller.reactions.delete({ id: 1 })).toEqual({ success: true });
  });
});

describe("reliability.activity", () => {
  it("returns the private project activity history", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.reliability.activity({ projectId: 1 });
    expect(result[0].eventType).toBe("project_created");
  });
});

describe("collaborators.suggestFromStories", () => {
  it("returns named, transcript-grounded people who may be invited to contribute", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.collaborators.suggestFromStories({ projectId: 1 });
    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]).toMatchObject({ name: "Uncle Joe", suggestedRole: "contributor" });
  });
});

function familySignup(overrides: Record<string, unknown> = {}) {
  const member = (firstName: string, lastName: string, secondLastName: string, age: number, email: string) => ({ firstName, lastName, secondLastName, age, email });
  return {
    password: "family-story-2026",
    firstName: "Rosa",
    lastName: "Lopez",
    secondLastName: "Diaz",
    age: 44,
    familyMembers: [
      member("Luis", "Lopez", "Ramos", 31, "luis@example.com"),
      member("Ana", "Garcia", "Silva", 29, "ana@example.com"),
      member("Pedro", "Lopez", "", 52, "pedro@example.com"),
    ],
    ...overrides,
  };
}

describe("auth.register", () => {
  it("creates a ten-entry trial account with three family members and writes a session cookie", async () => {
    const database = await import("./db");
    vi.mocked(database.getUserByEmail).mockResolvedValueOnce(undefined);
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.register(familySignup({ email: "family@example.com" }));
    expect(result.success).toBe(true);
    expect(result.user?.accountStatus).toBe("trial");
    expect(result.entryAllowance).toBe(10);
    expect((ctx.res.cookie as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalled();
    expect(database.createFamilySponsors).toHaveBeenCalledTimes(1);
  });
});

describe("auth.passwordLogin", () => {
  it("allows a current trial account to sign in with its password", async () => {
    const database = await import("./db");
    vi.mocked(database.getUserByEmail).mockResolvedValueOnce({ id: 3, openId: "trial_active", name: "Trial Family", email: "trial@example.com", loginMethod: "password_trial", role: "user", passwordHash: "salt:hash", trialStartedAt: new Date(), trialEndsAt: null, accountStatus: "trial", entryAllowance: 10, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() });
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.passwordLogin({ email: "trial@example.com", password: "family-story-2026" });
    expect(result.success).toBe(true);
    expect(result.entryAllowance).toBe(10);
  });

  it("rejects an explicitly deactivated account before issuing a new session", async () => {
    const database = await import("./db");
    vi.mocked(database.getUserByEmail).mockResolvedValueOnce({ id: 4, openId: "trial_expired", name: "Expired Family", email: "expired@example.com", loginMethod: "password_trial", role: "user", passwordHash: "salt:hash", trialStartedAt: new Date(), trialEndsAt: null, accountStatus: "expired", entryAllowance: 10, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() });
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.auth.passwordLogin({ email: "expired@example.com", password: "family-story-2026" })).rejects.toThrow("no longer active");
  });
});

describe("entry-based upgrade access", () => {
  it("blocks a new written memory when all ten free entries have been used", async () => {
    const database = await import("./db");
    vi.mocked(database.getEntryUsageByUserId).mockResolvedValueOnce(10);
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.memories.create({ projectId: 1, text: "One more family memory" })).rejects.toThrow("used all 10 included story entries");
  });

  it("no longer offers a charged $50 activation package", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      (caller.upgrade as unknown as { requestActivation: () => Promise<unknown> }).requestActivation()
    ).rejects.toThrow("No procedure found");
  });

  it("points exhausted families to their three family members instead of a paid plan", async () => {
    const database = await import("./db");
    vi.mocked(database.getEntryUsageByUserId).mockResolvedValueOnce(10);
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.memories.create({ projectId: 1, text: "One more family memory" })).rejects.toThrow("Ask your three family members");
  });
});

describe("admin.accounts", () => {
  it("shows entry usage, family sponsors and can activate the 50-entry plan", async () => {
    const { ctx } = createAuthContext("admin");
    const caller = appRouter.createCaller(ctx);
    const accounts = await caller.admin.accounts();
    expect(accounts[0]).toMatchObject({ email: "family@example.com", entryAllowance: 10, entriesUsed: 0, entriesRemaining: 10 });
    expect(accounts[0].familySupport).toMatchObject({ sponsors: [], summary: { confirmed: 0, total: 3 } });
    const activated = await caller.admin.activateEntryPlan({ userId: 2, entryAllowance: 50 });
    expect(activated).toMatchObject({ accountStatus: "active", entryAllowance: 50 });
  });
});
