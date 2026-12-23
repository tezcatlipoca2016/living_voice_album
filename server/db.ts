import { and, eq, isNotNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  chapters, InsertChapter, InsertProject, prompts, projects, users, InsertUser,
  customPrompts, InsertCustomPrompt, bookPages, InsertBookPage, pageElements,
  InsertPageElement, memories, InsertMemory, mindMapNodes, InsertMindMapNode,
  familyMembers, InsertFamilyMember, chapterPersonTags, InsertChapterPersonTag,
  shareLinks, InsertShareLink, shareLinkChapters, timelineEntries, InsertTimelineEntry,
  projectCollaborators, InsertProjectCollaborator, contributionRequests, InsertContributionRequest,
  storyReactions, InsertStoryReaction,
  projectActivity, InsertProjectActivity,
  upgradeRequests, InsertUpgradeRequest,
  familySponsors, InsertFamilySponsor,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── User queries ───

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createTrialUser(input: {
  openId: string;
  name: string;
  email: string;
  passwordHash: string;
  trialStartedAt: Date;
  firstName?: string;
  lastName?: string;
  secondLastName?: string | null;
  age?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(users).values({
    openId: input.openId,
    name: input.name,
    email: input.email.trim().toLowerCase(),
    loginMethod: "password_trial",
    passwordHash: input.passwordHash,
    firstName: input.firstName ?? null,
    lastName: input.lastName ?? null,
    secondLastName: input.secondLastName ?? null,
    age: input.age ?? null,
    trialStartedAt: input.trialStartedAt,
    trialEndsAt: null,
    accountStatus: "trial",
    entryAllowance: 10,
    lastSignedIn: input.trialStartedAt,
  });
  return getUserByOpenId(input.openId);
}

// ─── Family sponsors ───

export async function createFamilySponsors(rows: InsertFamilySponsor[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (rows.length === 0) return;
  await db.insert(familySponsors).values(rows);
}

export async function getFamilySponsorsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(familySponsors).where(eq(familySponsors.userId, userId)).orderBy(familySponsors.id);
}

export async function getFamilySponsorById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(familySponsors).where(eq(familySponsors.id, id)).limit(1);
  return result[0];
}

export async function getFamilySponsorByToken(token: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(familySponsors).where(eq(familySponsors.token, token)).limit(1);
  return result[0];
}

export async function getAllFamilySponsors() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(familySponsors).orderBy(familySponsors.userId, familySponsors.id);
}

export type FamilySponsorUpdate = Partial<{
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  age: number;
  email: string;
  status: "invited" | "confirmed" | "declined";
  token: string;
  inviteEmailSentAt: Date | null;
  confirmedAt: Date | null;
  declinedAt: Date | null;
}>;

export async function updateFamilySponsor(id: number, values: FamilySponsorUpdate) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(familySponsors).set(values).where(eq(familySponsors.id, id));
  return getFamilySponsorById(id);
}

/** Updates a sponsor's response only while it belongs to the given family. */
export async function setFamilySponsorStatus(
  id: number,
  userId: number,
  status: "confirmed" | "declined"
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(familySponsors)
    .set(status === "confirmed" ? { status, confirmedAt: new Date() } : { status, declinedAt: new Date() })
    .where(and(eq(familySponsors.id, id), eq(familySponsors.userId, userId)));
  return getFamilySponsorById(id);
}

export async function updateUserAccountStatus(userId: number, accountStatus: "trial" | "active" | "upgrade_required" | "expired") {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ accountStatus }).where(eq(users.id, userId));
}

export async function updateUserLastSignedIn(userId: number, lastSignedIn = new Date()) {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ lastSignedIn }).where(eq(users.id, userId));
}

export async function getUserById(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getEntryUsageByUserId(userId: number) {
  const db = await getDb();
  if (!db) return 0;
  const [recordings, writtenMemories] = await Promise.all([
    db.select({ id: chapters.id }).from(chapters).innerJoin(projects, eq(chapters.projectId, projects.id)).where(and(eq(projects.userId, userId), isNotNull(chapters.mediaUrl))),
    db.select({ id: memories.id }).from(memories).where(and(eq(memories.userId, userId), eq(memories.sourceType, "written"))),
  ]);
  return recordings.length + writtenMemories.length;
}

export async function getPasswordTrialAccounts() {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: users.id, name: users.name, email: users.email, accountStatus: users.accountStatus, entryAllowance: users.entryAllowance, createdAt: users.createdAt, lastSignedIn: users.lastSignedIn }).from(users).where(eq(users.loginMethod, "password_trial"));
}

export async function activateUserEntryPlan(userId: number, entryAllowance: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ accountStatus: "active", entryAllowance }).where(eq(users.id, userId));
  return getUserById(userId);
}

export async function getPendingUpgradeRequestByUserId(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(upgradeRequests).where(and(eq(upgradeRequests.userId, userId), eq(upgradeRequests.status, "requested"))).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createUpgradeRequest(request: InsertUpgradeRequest) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(upgradeRequests).values(request);
  const insertId = (result as any)[0]?.insertId;
  const created = await db.select().from(upgradeRequests).where(eq(upgradeRequests.id, insertId)).limit(1);
  return created[0];
}

// ─── Project queries ───

export async function getProjectsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projects).where(eq(projects.userId, userId));
}

export async function getProjectById(id: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createProject(project: InsertProject) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(projects).values(project);
  const insertId = (result as any)[0]?.insertId;
  return getProjectById(insertId, project.userId);
}

export async function updateProject(id: number, userId: number, updates: {
  title?: string;
  recipientName?: string | null;
  status?: string;
  coverTheme?: string;
  dedicationTitle?: string | null;
  dedicationText?: string | null;
  printReviewAcknowledged?: boolean;
  privacyMode?: "private" | "invite_only";
  privateSharingEnabled?: boolean;
  backupReminderDays?: number;
  lastBackupAt?: Date | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.title !== undefined) setValues.title = updates.title;
  if (updates.recipientName !== undefined) setValues.recipientName = updates.recipientName;
  if (updates.status !== undefined) setValues.status = updates.status;
  if (updates.coverTheme !== undefined) setValues.coverTheme = updates.coverTheme;
  if (updates.dedicationTitle !== undefined) setValues.dedicationTitle = updates.dedicationTitle;
  if (updates.dedicationText !== undefined) setValues.dedicationText = updates.dedicationText;
  if (updates.printReviewAcknowledged !== undefined) setValues.printReviewAcknowledged = updates.printReviewAcknowledged;
  if (updates.privacyMode !== undefined) setValues.privacyMode = updates.privacyMode;
  if (updates.privateSharingEnabled !== undefined) setValues.privateSharingEnabled = updates.privateSharingEnabled;
  if (updates.backupReminderDays !== undefined) setValues.backupReminderDays = updates.backupReminderDays;
  if (updates.lastBackupAt !== undefined) setValues.lastBackupAt = updates.lastBackupAt;
  if (Object.keys(setValues).length === 0) return getProjectById(id, userId);
  await db.update(projects).set(setValues).where(and(eq(projects.id, id), eq(projects.userId, userId)));
  return getProjectById(id, userId);
}

export async function deleteProject(id: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Delete all chapters belonging to this project first
  const projectChapters = await getChaptersByProjectId(id);
  for (const ch of projectChapters) {
    await db.delete(chapters).where(eq(chapters.id, ch.id));
  }
  await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, userId)));
}

// ─── Chapter queries ───

export async function getChaptersByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(chapters).where(eq(chapters.projectId, projectId));
  return rows.sort((a, b) => a.slotNumber - b.slotNumber || a.id - b.id);
}

export async function getChapterById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(chapters).where(eq(chapters.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createChapter(chapter: InsertChapter) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(chapters).values(chapter);
  const insertId = (result as any)[0]?.insertId;
  return getChapterById(insertId);
}

export async function updateChapter(id: number, updates: Partial<InsertChapter>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(chapters).set(updates).where(eq(chapters.id, id));
  return getChapterById(id);
}

export async function deleteChapter(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(chapters).where(eq(chapters.id, id));
}

export async function reorderChapters(projectId: number, chapterIds: number[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  for (let index = 0; index < chapterIds.length; index += 1) {
    await db.update(chapters).set({ slotNumber: index + 1 }).where(and(eq(chapters.id, chapterIds[index]), eq(chapters.projectId, projectId)));
  }
  return getChaptersByProjectId(projectId);
}

// ─── Prompt queries ───

export async function getAllPrompts() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(prompts);
}

// ─── Custom Prompt queries ───

export async function getCustomPromptsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(customPrompts).where(eq(customPrompts.userId, userId));
}

export async function getCustomPromptById(id: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(customPrompts).where(and(eq(customPrompts.id, id), eq(customPrompts.userId, userId))).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createCustomPrompt(prompt: InsertCustomPrompt) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(customPrompts).values(prompt);
  const insertId = (result as any)[0]?.insertId;
  return getCustomPromptById(insertId, prompt.userId);
}

export async function updateCustomPrompt(id: number, userId: number, updates: { text?: string; category?: string; sortOrder?: number }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.text !== undefined) setValues.text = updates.text;
  if (updates.category !== undefined) setValues.category = updates.category;
  if (updates.sortOrder !== undefined) setValues.sortOrder = updates.sortOrder;
  if (Object.keys(setValues).length === 0) return getCustomPromptById(id, userId);
  await db.update(customPrompts).set(setValues).where(and(eq(customPrompts.id, id), eq(customPrompts.userId, userId)));
  return getCustomPromptById(id, userId);
}

export async function deleteCustomPrompt(id: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(customPrompts).where(and(eq(customPrompts.id, id), eq(customPrompts.userId, userId)));
}

// ─── Book Pages ───

export async function getBookPagesByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(bookPages).where(eq(bookPages.projectId, projectId)).orderBy(bookPages.pageNumber);
}

export async function getBookPageById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.select().from(bookPages).where(eq(bookPages.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createBookPage(page: InsertBookPage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(bookPages).values(page);
  const insertId = (result as any)[0]?.insertId;
  return getBookPageById(insertId);
}

export async function updateBookPage(id: number, updates: { template?: string; chapterId?: number | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.template !== undefined) setValues.template = updates.template;
  if (updates.chapterId !== undefined) setValues.chapterId = updates.chapterId;
  if (Object.keys(setValues).length === 0) return getBookPageById(id);
  await db.update(bookPages).set(setValues).where(eq(bookPages.id, id));
  return getBookPageById(id);
}

export async function deleteBookPage(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Delete all elements on this page first
  await db.delete(pageElements).where(eq(pageElements.pageId, id));
  await db.delete(bookPages).where(eq(bookPages.id, id));
}

// ─── Page Elements ───

export async function getPageElementsByPageId(pageId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(pageElements).where(eq(pageElements.pageId, pageId)).orderBy(pageElements.zIndex);
}

export async function getPageElementById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.select().from(pageElements).where(eq(pageElements.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createPageElement(element: InsertPageElement) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(pageElements).values(element);
  const insertId = (result as any)[0]?.insertId;
  return getPageElementById(insertId);
}

export async function updatePageElement(id: number, updates: {
  xPercent?: number;
  yPercent?: number;
  widthPercent?: number;
  heightPercent?: number;
  content?: string;
  imageUrl?: string;
  zIndex?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.xPercent !== undefined) setValues.xPercent = updates.xPercent;
  if (updates.yPercent !== undefined) setValues.yPercent = updates.yPercent;
  if (updates.widthPercent !== undefined) setValues.widthPercent = updates.widthPercent;
  if (updates.heightPercent !== undefined) setValues.heightPercent = updates.heightPercent;
  if (updates.content !== undefined) setValues.content = updates.content;
  if (updates.imageUrl !== undefined) setValues.imageUrl = updates.imageUrl;
  if (updates.zIndex !== undefined) setValues.zIndex = updates.zIndex;
  if (Object.keys(setValues).length === 0) return getPageElementById(id);
  await db.update(pageElements).set(setValues).where(eq(pageElements.id, id));
  return getPageElementById(id);
}

export async function deletePageElement(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(pageElements).where(eq(pageElements.id, id));
}

// ─── Memories queries ───

export async function getMemoriesByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(memories).where(eq(memories.projectId, projectId));
}

export async function createMemory(memory: InsertMemory) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(memories).values(memory);
  const insertId = (result as any)[0]?.insertId;
  return getMemoryById(insertId);
}

export async function getMemoryById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(memories).where(eq(memories.id, id)).limit(1);
  return rows[0];
}

export async function updateMemory(id: number, updates: { keywords?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.keywords !== undefined) setValues.keywords = updates.keywords;
  if (Object.keys(setValues).length === 0) return getMemoryById(id);
  await db.update(memories).set(setValues).where(eq(memories.id, id));
  return getMemoryById(id);
}

export async function deleteMemory(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(memories).where(eq(memories.id, id));
}

// ─── Mind Map Nodes queries ───

export async function getMindMapNodesByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(mindMapNodes).where(eq(mindMapNodes.projectId, projectId));
}

export async function createMindMapNode(node: InsertMindMapNode) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(mindMapNodes).values(node);
  const insertId = (result as any)[0]?.insertId;
  return getMindMapNodeById(insertId);
}

export async function getMindMapNodeById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(mindMapNodes).where(eq(mindMapNodes.id, id)).limit(1);
  return rows[0];
}

export async function updateMindMapNode(id: number, updates: {
  label?: string;
  description?: string;
  category?: string;
  miniShortRequested?: boolean;
  xPercent?: number;
  yPercent?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.label !== undefined) setValues.label = updates.label;
  if (updates.description !== undefined) setValues.description = updates.description;
  if (updates.category !== undefined) setValues.category = updates.category;
  if (updates.miniShortRequested !== undefined) setValues.miniShortRequested = updates.miniShortRequested;
  if (updates.xPercent !== undefined) setValues.xPercent = updates.xPercent;
  if (updates.yPercent !== undefined) setValues.yPercent = updates.yPercent;
  if (Object.keys(setValues).length === 0) return getMindMapNodeById(id);
  await db.update(mindMapNodes).set(setValues).where(eq(mindMapNodes.id, id));
  return getMindMapNodeById(id);
}

export async function deleteMindMapNode(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(mindMapNodes).where(eq(mindMapNodes.id, id));
}

// ─── Family member tags ───

export async function getFamilyMembersByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(familyMembers).where(eq(familyMembers.projectId, projectId));
}

export async function getFamilyMemberById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(familyMembers).where(eq(familyMembers.id, id)).limit(1);
  return rows[0];
}

export async function createFamilyMember(member: InsertFamilyMember) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(familyMembers).values(member);
  const insertId = (result as any)[0]?.insertId;
  return getFamilyMemberById(insertId);
}

export async function updateFamilyMember(id: number, updates: { name?: string; relationship?: string | null; color?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.name !== undefined) setValues.name = updates.name;
  if (updates.relationship !== undefined) setValues.relationship = updates.relationship;
  if (updates.color !== undefined) setValues.color = updates.color;
  if (Object.keys(setValues).length === 0) return getFamilyMemberById(id);
  await db.update(familyMembers).set(setValues).where(eq(familyMembers.id, id));
  return getFamilyMemberById(id);
}

export async function deleteFamilyMember(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(chapterPersonTags).where(eq(chapterPersonTags.personId, id));
  await db.delete(familyMembers).where(eq(familyMembers.id, id));
}

export async function getChapterPersonTagsByChapterId(chapterId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(chapterPersonTags).where(eq(chapterPersonTags.chapterId, chapterId));
}

export async function getChapterTagsWithMembersByProjectId(projectId: number) {
  const projectChapters = await getChaptersByProjectId(projectId);
  const chapterIds = new Set(projectChapters.map(chapter => chapter.id));
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [allTags, members] = await Promise.all([
    db.select().from(chapterPersonTags),
    getFamilyMembersByProjectId(projectId),
  ]);
  const memberById = new Map(members.map(member => [member.id, member]));
  return allTags
    .filter(tag => chapterIds.has(tag.chapterId))
    .map(tag => ({ ...tag, person: memberById.get(tag.personId) }))
    .filter((tag): tag is typeof tag & { person: NonNullable<typeof tag.person> } => Boolean(tag.person));
}

export async function createChapterPersonTag(tag: InsertChapterPersonTag) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(chapterPersonTags).values(tag);
  const insertId = (result as any)[0]?.insertId;
  const rows = await db.select().from(chapterPersonTags).where(eq(chapterPersonTags.id, insertId)).limit(1);
  return rows[0];
}

export async function deleteChapterPersonTag(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(chapterPersonTags).where(eq(chapterPersonTags.id, id));
}

// ─── Private share links ───

export async function getShareLinkById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(shareLinks).where(eq(shareLinks.id, id)).limit(1);
  return rows[0];
}

export async function getShareLinksByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(shareLinks).where(eq(shareLinks.projectId, projectId));
}

export async function getShareLinkByToken(token: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(shareLinks).where(eq(shareLinks.token, token)).limit(1);
  return rows[0];
}

export async function createShareLink(link: InsertShareLink, chapterIds: number[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(shareLinks).values(link);
  const shareLinkId = (result as any)[0]?.insertId as number;
  if (chapterIds.length > 0) {
    await db.insert(shareLinkChapters).values(chapterIds.map(chapterId => ({ shareLinkId, chapterId })));
  }
  return getShareLinkById(shareLinkId);
}

export async function getShareLinkChapterIds(shareLinkId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(shareLinkChapters).where(eq(shareLinkChapters.shareLinkId, shareLinkId));
  return rows.map(row => row.chapterId);
}

export async function revokeShareLink(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(shareLinks).set({ revokedAt: new Date() }).where(eq(shareLinks.id, id));
  return getShareLinkById(id);
}

export async function getProjectForPublicShare(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return rows[0];
}

// ─── Timeline queries ───

export async function getTimelineEntriesByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(timelineEntries).where(eq(timelineEntries.projectId, projectId));
  return rows.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.sortOrder - b.sortOrder || a.id - b.id);
}

export async function getTimelineEntryById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(timelineEntries).where(eq(timelineEntries.id, id)).limit(1);
  return rows[0];
}

export async function createTimelineEntry(entry: InsertTimelineEntry) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(timelineEntries).values(entry);
  const id = (result as any)[0]?.insertId;
  return getTimelineEntryById(id);
}

export async function updateTimelineEntry(id: number, updates: Partial<InsertTimelineEntry>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(timelineEntries).set(updates).where(eq(timelineEntries.id, id));
  return getTimelineEntryById(id);
}

export async function deleteTimelineEntry(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(timelineEntries).where(eq(timelineEntries.id, id));
}

// ─── Family collaboration queries ───

export async function getCollaboratorsByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectCollaborators).where(eq(projectCollaborators.projectId, projectId));
}

export async function getCollaboratorById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(projectCollaborators).where(eq(projectCollaborators.id, id)).limit(1);
  return rows[0];
}

export async function createCollaborator(value: InsertProjectCollaborator) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(projectCollaborators).values(value);
  return getCollaboratorById((result as any)[0]?.insertId);
}

export async function updateCollaborator(id: number, updates: Partial<InsertProjectCollaborator>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(projectCollaborators).set(updates).where(eq(projectCollaborators.id, id));
  return getCollaboratorById(id);
}

export async function deleteCollaborator(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(projectCollaborators).where(eq(projectCollaborators.id, id));
}

export async function getContributionRequestsByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(contributionRequests).where(eq(contributionRequests.projectId, projectId));
}

export async function getContributionRequestById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(contributionRequests).where(eq(contributionRequests.id, id)).limit(1);
  return rows[0];
}

export async function createContributionRequest(value: InsertContributionRequest) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(contributionRequests).values(value);
  return getContributionRequestById((result as any)[0]?.insertId);
}

export async function updateContributionRequest(id: number, updates: Partial<InsertContributionRequest>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(contributionRequests).set(updates).where(eq(contributionRequests.id, id));
  return getContributionRequestById(id);
}

export async function deleteContributionRequest(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(contributionRequests).where(eq(contributionRequests.id, id));
}

export async function getStoryReactionsByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(storyReactions).where(eq(storyReactions.projectId, projectId));
}

export async function getStoryReactionById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(storyReactions).where(eq(storyReactions.id, id)).limit(1);
  return rows[0];
}

export async function createStoryReaction(value: InsertStoryReaction) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(storyReactions).values(value);
  return getStoryReactionById((result as any)[0]?.insertId);
}

export async function deleteStoryReaction(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(storyReactions).where(eq(storyReactions.id, id));
}

// ─── Private project activity ───

export async function getProjectActivityByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(projectActivity).where(eq(projectActivity.projectId, projectId));
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 100);
}

export async function recordProjectActivity(value: InsertProjectActivity) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(projectActivity).values(value);
  const id = (result as any)[0]?.insertId;
  const rows = await db.select().from(projectActivity).where(eq(projectActivity.id, id)).limit(1);
  return rows[0];
}
