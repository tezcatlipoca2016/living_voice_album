import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { chapters, InsertChapter, InsertProject, prompts, projects, users, InsertUser, customPrompts, InsertCustomPrompt } from "../drizzle/schema";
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
