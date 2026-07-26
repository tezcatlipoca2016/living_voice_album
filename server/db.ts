import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { chapters, InsertChapter, InsertProject, prompts, projects, users, InsertUser, customPrompts, InsertCustomPrompt, bookPages, InsertBookPage, pageElements, InsertPageElement, memories, InsertMemory, mindMapNodes, InsertMindMapNode } from "../drizzle/schema";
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

export async function updateProject(id: number, userId: number, updates: { title?: string; recipientName?: string; status?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const setValues: Record<string, unknown> = {};
  if (updates.title !== undefined) setValues.title = updates.title;
  if (updates.recipientName !== undefined) setValues.recipientName = updates.recipientName;
  if (updates.status !== undefined) setValues.status = updates.status;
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
  return db.select().from(chapters).where(eq(chapters.projectId, projectId));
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
