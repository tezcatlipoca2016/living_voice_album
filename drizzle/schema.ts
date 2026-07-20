import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * A family legacy book project.
 * Each user can have one or more projects, each representing a printed photo book.
 */
export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  recipientName: varchar("recipientName", { length: 255 }),
  status: mysqlEnum("status", ["draft", "recording", "printing", "completed"]).default("draft").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Project = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;

/**
 * Individual chapters within a project.
 * Each chapter maps to a page in the printed book and contains:
 * - An interview prompt (question for the senior)
 * - An optional uploaded photo
 * - An optional audio/video recording
 * - A generated QR code linking to the recording
 */
export const chapters = mysqlTable("chapters", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  slotNumber: int("slotNumber").notNull(),
  promptText: text("promptText").notNull(),
  // Photo metadata
  photoUrl: varchar("photoUrl", { length: 512 }),
  photoKey: varchar("photoKey", { length: 512 }),
  // Audio/video recording metadata
  mediaUrl: varchar("mediaUrl", { length: 512 }),
  mediaKey: varchar("mediaKey", { length: 512 }),
  mediaType: mysqlEnum("mediaType", ["audio", "video"]),
  durationSeconds: int("durationSeconds"),
  // QR code linking to the media URL
  qrCodeUrl: varchar("qrCodeUrl", { length: 512 }),
  qrCodeKey: varchar("qrCodeKey", { length: 512 }),
  // AI-generated transcript of the recording
  transcript: text("transcript"),
  transcriptLanguage: varchar("transcriptLanguage", { length: 10 }),
  // AI-generated chapter title and summary from transcript
  chapterTitle: varchar("chapterTitle", { length: 255 }),
  chapterSummary: text("chapterSummary"),
  // Chapter status
  status: mysqlEnum("status", ["empty", "photo_only", "audio_only", "complete"]).default("empty").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Chapter = typeof chapters.$inferSelect;
export type InsertChapter = typeof chapters.$inferInsert;

/**
 * Curated interview prompts available to all users.
 * These are the guided questions shown in the carousel.
 */
export const prompts = mysqlTable("prompts", {
  id: int("id").autoincrement().primaryKey(),
  text: text("text").notNull(),
  category: varchar("category", { length: 64 }),
  sortOrder: int("sortOrder").default(0).notNull(),
});

export type Prompt = typeof prompts.$inferSelect;
export type InsertPrompt = typeof prompts.$inferInsert;

/**
 * Custom interview prompts created by individual families.
 * These appear alongside the curated prompts in the recording carousel,
 * allowing families to tailor questions to their loved one's unique life story.
 */
export const customPrompts = mysqlTable("customPrompts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  text: text("text").notNull(),
  category: varchar("category", { length: 64 }).default("Custom"),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CustomPrompt = typeof customPrompts.$inferSelect;
export type InsertCustomPrompt = typeof customPrompts.$inferInsert;

/**
 * Book pages within a project.
 * Each page represents a single spread in the printed legacy book.
 * Pages can be customized with a layout editor (drag-and-drop images, text areas).
 */
export const bookPages = mysqlTable("bookPages", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  chapterId: int("chapterId"),
  pageNumber: int("pageNumber").notNull(),
  template: mysqlEnum("template", ["classic", "modern", "minimal", "story" ]).default("classic").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type BookPage = typeof bookPages.$inferSelect;
export type InsertBookPage = typeof bookPages.$inferInsert;

/**
 * Individual elements placed on a book page (images, text blocks, QR codes).
 * Positions and sizes are stored as percentages so they scale to any page size.
 */
export const pageElements = mysqlTable("pageElements", {
  id: int("id").autoincrement().primaryKey(),
  pageId: int("pageId").notNull(),
  type: mysqlEnum("type", ["image", "text", "qr_code"]).notNull(),
  // Position as percentage of page dimensions (0-100)
  xPercent: int("xPercent").default(10).notNull(),
  yPercent: int("yPercent").default(10).notNull(),
  widthPercent: int("widthPercent").default(40).notNull(),
  heightPercent: int("heightPercent").default(40).notNull(),
  // Content
  content: text("content"), // text content for text elements, URL for images/QR
  imageUrl: varchar("imageUrl", { length: 512 }),
  zIndex: int("zIndex").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type PageElement = typeof pageElements.$inferSelect;
export type InsertPageElement = typeof pageElements.$inferInsert;
