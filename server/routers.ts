import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router, protectedProcedure } from "./_core/trpc";
import {
  getProjectsByUserId,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  getChaptersByProjectId,
  getChapterById,
  createChapter,
  updateChapter,
  deleteChapter,
  reorderChapters,
  getAllPrompts,
  getCustomPromptsByUserId,
  createCustomPrompt,
  updateCustomPrompt,
  deleteCustomPrompt,
  upsertUser,
  getUserByOpenId,
  getUserByEmail,
  getUserById,
  createTrialUser,
  updateUserAccountStatus,
  updateUserLastSignedIn,
  getEntryUsageByUserId,
  getPasswordTrialAccounts,
  activateUserEntryPlan,
  getPendingUpgradeRequestByUserId,
  createUpgradeRequest,
  createFamilySponsors,
  getFamilySponsorsByUserId,
  updateFamilySponsor,
  getAllFamilySponsors,
  getBookPagesByProjectId,
  getBookPageById,
  createBookPage,
  updateBookPage,
  deleteBookPage,
  getPageElementsByPageId,
  getPageElementById,
  createPageElement,
  updatePageElement,
  deletePageElement,
  getMemoriesByProjectId,
  getMemoryById,
  createMemory,
  updateMemory,
  deleteMemory,
  getMindMapNodesByProjectId,
  getMindMapNodeById,
  createMindMapNode,
  updateMindMapNode,
  deleteMindMapNode,
  getFamilyMembersByProjectId,
  getFamilyMemberById,
  createFamilyMember,
  updateFamilyMember,
  deleteFamilyMember,
  getChapterPersonTagsByChapterId,
  getChapterTagsWithMembersByProjectId,
  createChapterPersonTag,
  deleteChapterPersonTag,
  getShareLinkById,
  getShareLinksByProjectId,
  getShareLinkByToken,
  createShareLink,
  getShareLinkChapterIds,
  revokeShareLink,
  getProjectForPublicShare,
  getTimelineEntriesByProjectId,
  getTimelineEntryById,
  createTimelineEntry,
  updateTimelineEntry,
  deleteTimelineEntry,
  getCollaboratorsByProjectId,
  getCollaboratorById,
  createCollaborator,
  updateCollaborator,
  deleteCollaborator,
  getContributionRequestsByProjectId,
  getContributionRequestById,
  createContributionRequest,
  updateContributionRequest,
  deleteContributionRequest,
  getStoryReactionsByProjectId,
  getStoryReactionById,
  createStoryReaction,
  deleteStoryReaction,
  getProjectActivityByProjectId,
  recordProjectActivity,
} from "./db";
import { storagePut, storageGetSignedUrl } from "./storage";
import { transcribeAudio } from "./_core/voiceTranscription";
import { invokeLLM } from "./_core/llm";
import { sdk } from "./_core/sdk";
import { hashPassword, verifyPassword } from "./passwords";
import {
  FAMILY_SPONSOR_COUNT,
  FAMILY_SUPPORT_ENTRY_ALLOWANCE,
  validateFamilyMember,
  validateFamilySponsors,
  summarizeFamilySupport,
} from "@shared/familySupport";
import {
  accountDisplayName,
  buildSponsorInviteRows,
  deliverSponsorInvite,
  familySupportView,
  getSponsorForFamily,
  publicInviteView,
  recheckFamilySupportActivation,
  requestOrigin,
  respondToSponsorInvite,
} from "./familySupportService";
import { isInviteEmailConfigured } from "./familyInviteEmail";
import QRCode from "qrcode";
import { nanoid } from "nanoid";
import { decodeRecording, fallbackKeywords, parseKeywords, MAX_RECORDING_BASE64_LENGTH, MAX_RECORDING_DURATION_SECONDS } from "./recordingValidation";

function absoluteMediaUrl(url: string, req: { protocol: string; headers: { host?: string } }) {
  return new URL(url, `${req.protocol}://${req.headers.host}`).toString();
}

function optionalError(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function storedKeywords(keywords: string | null) {
  try {
    return parseKeywords(JSON.parse(keywords || "[]"));
  } catch {
    return [];
  }
}

async function assertEntryAllowance(user: { id: number; role: "user" | "admin"; entryAllowance: number; accountStatus: "trial" | "active" | "upgrade_required" | "expired" }) {
  if (user.role === "admin") return { entriesUsed: 0, entriesRemaining: Number.POSITIVE_INFINITY };
  const entriesUsed = await getEntryUsageByUserId(user.id);
  const entriesRemaining = Math.max(0, user.entryAllowance - entriesUsed);
  if (entriesRemaining <= 0) {
    if (user.accountStatus !== "upgrade_required") await updateUserAccountStatus(user.id, "upgrade_required");
    throw new Error(`You have used all ${user.entryAllowance} included story entries. Ask your three family members to confirm their shares to unlock more stories.`);
  }
  return { entriesUsed, entriesRemaining };
}

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    trialStatus: protectedProcedure.query(async ({ ctx }) => {
      const user = ctx.user;
      const entriesUsed = user.role === "admin" ? 0 : await getEntryUsageByUserId(user.id);
      const entriesRemaining = user.role === "admin" ? null : Math.max(0, user.entryAllowance - entriesUsed);
      const familySupport = user.role === "admin" || user.loginMethod !== "password_trial"
        ? null
        : familySupportView(await getFamilySponsorsByUserId(user.id)).summary;
      return {
        accountStatus: user.accountStatus,
        isTrial: user.accountStatus === "trial",
        entryAllowance: user.entryAllowance,
        entriesUsed,
        entriesRemaining,
        upgradeRequired: user.role !== "admin" && entriesRemaining === 0,
        familySupport,
      };
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),

    register: publicProcedure
      .input(z.object({
        email: z.string().email().max(320),
        password: z.string().min(8, "Use at least 8 characters").max(128),
        name: z.string().trim().min(1).max(255).optional(),
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        secondLastName: z.string().trim().max(80).optional().nullable(),
        age: z.number().int().min(0).max(120),
        familyMembers: z
          .array(
            z.object({
              firstName: z.string().max(80),
              lastName: z.string().max(80),
              secondLastName: z.string().max(80).optional().nullable(),
              age: z.union([z.number(), z.string()]),
              email: z.string().max(320),
            })
          )
          .length(FAMILY_SPONSOR_COUNT, `Add exactly ${FAMILY_SPONSOR_COUNT} family members`),
      }))
      .mutation(async ({ ctx, input }) => {
        const email = input.email.trim().toLowerCase();
        const profile = validateFamilyMember(
          { ...input, email },
          { requireEmail: true }
        );
        if (!profile.ok) throw new Error(`Your account: ${profile.error.message}`);
        const sponsors = validateFamilySponsors(email, input.familyMembers);
        if (!sponsors.ok) {
          const label = sponsors.index >= 0 ? `Family member ${sponsors.index + 1}: ` : "";
          throw new Error(`${label}${sponsors.error.message}`);
        }
        const existing = await getUserByEmail(email);
        if (existing) throw new Error("An account already uses this email. Please sign in instead.");
        const trialStartedAt = new Date();
        const displayName = input.name?.trim() || [profile.member.firstName, profile.member.lastName, profile.member.secondLastName].filter(Boolean).join(" ");
        const user = await createTrialUser({
          openId: `trial_${nanoid(24)}`,
          name: displayName,
          email,
          passwordHash: await hashPassword(input.password),
          trialStartedAt,
          firstName: profile.member.firstName,
          lastName: profile.member.lastName,
          secondLastName: profile.member.secondLastName,
          age: profile.member.age,
        });
        if (!user) throw new Error("Could not create your trial account. Please try again.");
        await createFamilySponsors(buildSponsorInviteRows(user.id, sponsors.members));
        const origin = requestOrigin(ctx.req);
        // Invitations are best effort; families can also share the links themselves.
        if (isInviteEmailConfigured()) {
          void getFamilySponsorsByUserId(user.id)
            .then(rows =>
              Promise.all(
                rows.map(sponsor =>
                  deliverSponsorInvite(sponsor, accountDisplayName(user), origin).catch(() => "failed" as const)
                )
              )
            )
            .catch(() => undefined);
        }
        const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name || displayName, expiresInMs: ONE_YEAR_MS });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        return {
          success: true,
          user,
          entryAllowance: user.entryAllowance,
          familySupport: summarizeFamilySupport(sponsors.members.map(() => ({ status: "invited" as const }))),
        };
      }),

    passwordLogin: publicProcedure
      .input(z.object({ email: z.string().email().max(320), password: z.string().min(1).max(128) }))
      .mutation(async ({ ctx, input }) => {
        const user = await getUserByEmail(input.email);
        if (!user || user.loginMethod !== "password_trial" || !(await verifyPassword(input.password, user.passwordHash))) {
          throw new Error("Invalid email or password");
        }
        if (user.accountStatus === "expired") throw new Error("This account is no longer active. Please contact support.");
        await updateUserLastSignedIn(user.id);
        const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name || "Family member", expiresInMs: ONE_YEAR_MS });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        return { success: true, user, entryAllowance: user.entryAllowance };
      }),

    // ─── Admin/Password Login (for testing) ───
    adminLogin: publicProcedure
      .input(z.object({
        username: z.string().min(1),
        password: z.string().min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        // Simple admin credentials for testing
        if (input.username !== "admin" || input.password !== "admin") {
          throw new Error("Invalid credentials");
        }

        const adminOpenId = "admin-test-user";

        // Upsert admin user in DB
        await upsertUser({
          openId: adminOpenId,
          name: "Admin",
          email: "admin@livingvoice.test",
          loginMethod: "admin",
          role: "admin",
          lastSignedIn: new Date(),
        });

        // Create session token
        const sessionToken = await sdk.createSessionToken(adminOpenId, {
          name: "Admin",
          expiresInMs: ONE_YEAR_MS,
        });

        // Set session cookie
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });

        const user = await getUserByOpenId(adminOpenId);
        return { success: true, user };
    }),
  }),

  admin: router({
    accounts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new Error("Admin access required");
      const accounts = await getPasswordTrialAccounts();
      const allSponsors = await getAllFamilySponsors();
      return Promise.all(accounts.map(async account => {
        const entriesUsed = await getEntryUsageByUserId(account.id);
        const sponsors = allSponsors.filter(sponsor => sponsor.userId === account.id);
        return {
          ...account,
          entriesUsed,
          entriesRemaining: Math.max(0, account.entryAllowance - entriesUsed),
          familySupport: familySupportView(sponsors),
        };
      }));
    }),
    activateEntryPlan: protectedProcedure
      .input(z.object({ userId: z.number(), entryAllowance: z.number().int().min(1).max(500).default(50) }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new Error("Admin access required");
        const account = await getUserById(input.userId);
        if (!account || account.loginMethod !== "password_trial") throw new Error("Trial account not found");
        return activateUserEntryPlan(input.userId, input.entryAllowance);
      }),
    setAccountStatus: protectedProcedure
      .input(z.object({ userId: z.number(), accountStatus: z.enum(["trial", "active", "upgrade_required", "expired"]) }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new Error("Admin access required");
        const account = await getUserById(input.userId);
        if (!account || account.loginMethod !== "password_trial") throw new Error("Trial account not found");
        await updateUserAccountStatus(input.userId, input.accountStatus);
        return getUserById(input.userId);
      }),
  }),

  upgrade: router({
    status: protectedProcedure.query(async ({ ctx }) => {
      const entriesUsed = ctx.user.role === "admin" ? 0 : await getEntryUsageByUserId(ctx.user.id);
      const entriesRemaining = ctx.user.role === "admin" ? null : Math.max(0, ctx.user.entryAllowance - entriesUsed);
      const pendingRequest = await getPendingUpgradeRequestByUserId(ctx.user.id);
      const familySupport = familySupportView(await getFamilySponsorsByUserId(ctx.user.id)).summary;
      return { entryAllowance: ctx.user.entryAllowance, entriesUsed, entriesRemaining, accountStatus: ctx.user.accountStatus, pendingRequest, familySupport };
    }),
  }),

  familySupport: router({
    status: protectedProcedure.query(async ({ ctx }) => {
      const sponsors = await getFamilySponsorsByUserId(ctx.user.id);
      return {
        ...familySupportView(sponsors),
        emailDeliveryConfigured: isInviteEmailConfigured(),
        accountActive: ctx.user.accountStatus === "active",
        entryAllowance: ctx.user.entryAllowance,
      };
    }),
    updateInvite: protectedProcedure
      .input(
        z.object({
          sponsorId: z.number().int().positive(),
          firstName: z.string().max(80),
          lastName: z.string().max(80),
          secondLastName: z.string().max(80).optional().nullable(),
          age: z.union([z.number(), z.string()]),
          email: z.string().max(320),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const sponsor = await getSponsorForFamily(input.sponsorId, ctx.user.id);
        if (!sponsor) throw new Error("That family member is not part of your account.");
        if (sponsor.status === "confirmed") throw new Error("This family member has already confirmed their share.");
        const member = validateFamilyMember(input, { requireEmail: true });
        if (!member.ok) throw new Error(member.error.message);
        const email = member.member.email as string;
        if (email === (ctx.user.email ?? "").toLowerCase()) throw new Error("This is your own account email. Use a family member's email.");
        const others = (await getFamilySponsorsByUserId(ctx.user.id)).filter(other => other.id !== sponsor.id);
        if (others.some(other => other.email.toLowerCase() === email)) {
          throw new Error("Another family member already uses this email address.");
        }
        const updated = await updateFamilySponsor(sponsor.id, {
          firstName: member.member.firstName,
          lastName: member.member.lastName,
          secondLastName: member.member.secondLastName,
          age: member.member.age,
          email,
          status: "invited",
          token: nanoid(40),
          confirmedAt: null,
          declinedAt: null,
          inviteEmailSentAt: null,
        });
        if (!updated) throw new Error("Could not update this family member.");
        const emailResult = await deliverSponsorInvite(updated, accountDisplayName(ctx.user), requestOrigin(ctx.req));
        const sponsors = await getFamilySponsorsByUserId(ctx.user.id);
        return { ...familySupportView(sponsors), emailResult };
      }),
    sendInviteEmail: protectedProcedure
      .input(z.object({ sponsorId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const sponsor = await getSponsorForFamily(input.sponsorId, ctx.user.id);
        if (!sponsor) throw new Error("That family member is not part of your account.");
        if (sponsor.status === "confirmed") throw new Error("This family member has already confirmed their share.");
        const emailResult = await deliverSponsorInvite(sponsor, accountDisplayName(ctx.user), requestOrigin(ctx.req));
        return { emailResult, configured: isInviteEmailConfigured() };
      }),
    publicInvite: publicProcedure
      .input(z.object({ token: z.string().min(10).max(64) }))
      .query(async ({ input }) => {
        const { getFamilySponsorByToken, getUserById } = await import("./db");
        const sponsor = await getFamilySponsorByToken(input.token);
        if (!sponsor) return null;
        const owner = await getUserById(sponsor.userId);
        return publicInviteView(sponsor, owner);
      }),
    respond: publicProcedure
      .input(
        z.object({
          token: z.string().min(10).max(64),
          response: z.enum(["confirmed", "declined"]),
        })
      )
      .mutation(async ({ input }) => {
        const outcome = await respondToSponsorInvite(input.token, input.response);
        if (!outcome) throw new Error("This invitation link is not valid.");
        return {
          status: outcome.sponsor.status,
          inviteeFirstName: outcome.sponsor.firstName,
          accountActivated: outcome.accountActivated,
          confirmedCount: outcome.summary.confirmed,
          total: outcome.summary.total,
        };
      }),
    recheckActivation: protectedProcedure.mutation(async ({ ctx }) => {
      await recheckFamilySupportActivation(ctx.user.id);
      return familySupportView(await getFamilySponsorsByUserId(ctx.user.id));
    }),
  }),

  // ─── Prompts (curated defaults) ───
  prompts: router({
    list: publicProcedure.query(async () => {
      return getAllPrompts();
    }),
  }),

  // ─── Custom Prompts (user-created) ───
  customPrompts: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return getCustomPromptsByUserId(ctx.user.id);
    }),

    create: protectedProcedure
      .input(z.object({
        text: z.string().min(1).max(500),
        category: z.string().max(64).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return createCustomPrompt({
          userId: ctx.user.id,
          text: input.text,
          category: input.category,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        text: z.string().min(1).max(500).optional(),
        category: z.string().max(64).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return updateCustomPrompt(input.id, ctx.user.id, {
          text: input.text,
          category: input.category,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await deleteCustomPrompt(input.id, ctx.user.id);
        return { success: true } as const;
      }),

    // ─── AI Prompt Generation ───
    generate: protectedProcedure
      .input(z.object({
        description: z.string().min(10).max(2000),
      }))
      .mutation(async ({ input }) => {
        const systemPrompt = `You are an expert oral historian and family legacy interviewer. Your task is to generate personalized, thoughtful interview questions for a family legacy book project. Given a brief description of a family member's life, create questions that will elicit meaningful, emotionally rich stories and memories. Questions should be warm, specific, and tailored to the details provided. Each question should be open-ended and invite storytelling rather than yes/no answers. Return exactly 8 questions.`;

        const userPrompt = `Based on this description of a family member, generate 8 personalized interview questions for a legacy book:

"${input.description}"

Return the questions as a JSON object with this exact structure:
{"questions": [{"text": "the question text", "category": "a short category like Childhood, Career, Family, etc."}]}`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "interview_questions",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  questions: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        text: { type: "string", description: "The interview question" },
                        category: { type: "string", description: "Short category label" },
                      },
                      required: ["text", "category"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["questions"],
                additionalProperties: false,
              },
            },
          },
        });

        const rawContent = response.choices[0]?.message?.content;
        const content = typeof rawContent === "string" ? rawContent : "";
        if (!content) {
          return { questions: [] };
        }

        try {
          const parsed = JSON.parse(content);
          return parsed;
        } catch {
          return { questions: [] };
        }
      }),
  }),

  // ─── Projects ───
  projects: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return getProjectsByUserId(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        return getProjectById(input.id, ctx.user.id);
      }),

    create: protectedProcedure
      .input(z.object({
        title: z.string().min(1).max(255),
        recipientName: z.string().max(255).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await createProject({
          userId: ctx.user.id,
          title: input.title,
          recipientName: input.recipientName,
        });
        if (project) await recordProjectActivity({ projectId: project.id, actorName: ctx.user.name, eventType: "project_created", description: "Created this legacy book project" });
        return project;
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().min(1).max(255).optional(),
        recipientName: z.string().max(255).nullable().optional(),
        status: z.enum(["draft", "recording", "printing", "completed"]).optional(),
        coverTheme: z.enum(["heritage", "classic", "modern", "minimal", "story"]).optional(),
        dedicationTitle: z.string().max(255).nullable().optional(),
        dedicationText: z.string().max(3000).nullable().optional(),
        printReviewAcknowledged: z.boolean().optional(),
        privacyMode: z.enum(["private", "invite_only"]).optional(),
        privateSharingEnabled: z.boolean().optional(),
        backupReminderDays: z.number().int().min(7).max(365).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await updateProject(input.id, ctx.user.id, {
          title: input.title,
          recipientName: input.recipientName,
          status: input.status,
          coverTheme: input.coverTheme,
          dedicationTitle: input.dedicationTitle,
          dedicationText: input.dedicationText,
          printReviewAcknowledged: input.printReviewAcknowledged,
          privacyMode: input.privacyMode,
          privateSharingEnabled: input.privateSharingEnabled,
          backupReminderDays: input.backupReminderDays,
        });
        if (project) await recordProjectActivity({ projectId: input.id, actorName: ctx.user.name, eventType: "project_updated", description: "Updated project settings" });
        return project;
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.id, ctx.user.id);
        if (!project) throw new Error("Project not found");
        await deleteProject(input.id, ctx.user.id);
        return { success: true } as const;
      }),
  }),

  reliability: router({
    activity: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getProjectActivityByProjectId(input.projectId);
      }),
    markBackup: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        const updated = await updateProject(input.projectId, ctx.user.id, { lastBackupAt: new Date() });
        await recordProjectActivity({ projectId: input.projectId, actorName: ctx.user.name, eventType: "backup_confirmed", description: "Confirmed an offline backup was created" });
        return updated;
      }),
  }),

  // ─── Chapters ───
  chapters: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        // Verify project belongs to user
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getChaptersByProjectId(input.projectId);
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        promptText: z.string().min(1),
        slotNumber: z.number().int().min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return createChapter({
          projectId: input.projectId,
          promptText: input.promptText,
          slotNumber: input.slotNumber,
        });
      }),

    reorder: protectedProcedure
      .input(z.object({ projectId: z.number(), chapterIds: z.array(z.number()).min(1) }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        const current = await getChaptersByProjectId(input.projectId);
        const currentIds = current.map(chapter => chapter.id).sort((a, b) => a - b);
        const submittedIds = [...input.chapterIds].sort((a, b) => a - b);
        if (currentIds.length !== submittedIds.length || currentIds.some((id, index) => id !== submittedIds[index])) {
          throw new Error("Chapter order does not match this project");
        }
        return reorderChapters(input.projectId, input.chapterIds);
      }),

    updatePhoto: protectedProcedure
      .input(z.object({
        chapterId: z.number(),
        photoData: z.string(), // base64-encoded image data
        contentType: z.string().default("image/jpeg"),
      }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");

        // Verify ownership via project
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");

        const buffer = Buffer.from(input.photoData, "base64");
        const ext = ({ "image/png": "png", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[input.contentType] ?? "jpg";
        const { key, url } = await storagePut(
          `projects/${chapter.projectId}/chapters/${chapter.id}/photo.${ext}`,
          buffer,
          input.contentType,
        );

        const updated = await updateChapter(chapter.id, {
          photoUrl: url,
          photoKey: key,
          status: chapter.mediaUrl ? "complete" : "photo_only",
        });

        return updated;
      }),

    uploadRecording: protectedProcedure
      .input(z.object({
        chapterId: z.number(),
        mediaData: z.string().min(1).max(MAX_RECORDING_BASE64_LENGTH),
        mediaType: z.enum(["audio", "video"]),
        contentType: z.string().min(1).max(200),
        durationSeconds: z.number().int().positive().max(MAX_RECORDING_DURATION_SECONDS).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");

        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        const { buffer, contentType, extension } = decodeRecording(input);
        if (!chapter.mediaUrl) await assertEntryAllowance(ctx.user);

        const { key, url } = await storagePut(
          `projects/${chapter.projectId}/chapters/${chapter.id}/recording.${extension}`,
          buffer,
          contentType,
        );

        // Commit the recording first: QR/transcription services must never lose a story.
        let updated = await updateChapter(chapter.id, {
          mediaUrl: url,
          mediaKey: key,
          mediaType: input.mediaType,
          durationSeconds: input.durationSeconds ?? null,
          qrCodeUrl: null,
          qrCodeKey: null,
          // A replacement must not keep the previous recording's transcript.
          transcript: chapter.mediaUrl ? null : chapter.transcript,
          transcriptLanguage: chapter.mediaUrl ? null : chapter.transcriptLanguage,
          status: chapter.photoUrl ? "complete" : "audio_only",
        });
        if (!updated) throw new Error("Recording uploaded but could not be saved to this chapter. Please retry.");

        let qrCodeError: string | null = null;
        let transcriptionError: string | null = null;
        let transcriptionStatus: "complete" | "failed" | "not_requested" = "not_requested";
        try {
          const qrSvg = await generateQrSvg(absoluteMediaUrl(url, ctx.req));
          const { key: qrKey, url: qrUrl } = await storagePut(
            `projects/${chapter.projectId}/chapters/${chapter.id}/qrcode.svg`,
            Buffer.from(qrSvg, "utf-8"),
            "image/svg+xml",
          );
          const withQr = await updateChapter(chapter.id, { qrCodeUrl: qrUrl, qrCodeKey: qrKey });
          if (!withQr) throw new Error("QR code could not be saved");
          updated = withQr;
        } catch (err) {
          qrCodeError = optionalError(err, "QR code generation failed");
          console.error("[Recording QR] Failed for chapter", chapter.id, err);
        }

        // Preserve automatic audio transcription, but it is optional and independently retryable.
        if (input.mediaType === "audio") {
          try {
            if (buffer.length > 16 * 1024 * 1024) {
              throw new Error("Recording saved, but transcription supports files up to 16 MB");
            }
            const fullUrl = await storageGetSignedUrl(key);
            const transcriptResult = await transcribeAudio({
              audioUrl: fullUrl,
              language: "en",
              prompt: "Transcribe this family story recording",
            });
            if ("error" in transcriptResult) throw new Error(transcriptResult.error);
            if (!transcriptResult.text?.trim()) throw new Error("Transcription returned no text");
            const withTranscript = await updateChapter(chapter.id, {
              transcript: transcriptResult.text,
              transcriptLanguage: transcriptResult.language,
            });
            if (!withTranscript) throw new Error("Transcript could not be saved");
            updated = withTranscript;
            transcriptionStatus = "complete";
          } catch (err) {
            transcriptionStatus = "failed";
            transcriptionError = optionalError(err, "Transcription failed");
            console.error("[Transcription] Failed for chapter", chapter.id, err);
          }
        }

        return {
          ...updated,
          recordingSaved: true as const,
          qrCodeStatus: qrCodeError ? "failed" as const : "complete" as const,
          qrCodeError,
          transcriptionStatus,
          transcriptionError,
        };
      }),

    transcribe: protectedProcedure
      .input(z.object({ chapterId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        if (!chapter.mediaUrl) throw new Error("No recording found for this chapter");

        const fullUrl = chapter.mediaKey
          ? await storageGetSignedUrl(chapter.mediaKey)
          : absoluteMediaUrl(chapter.mediaUrl, ctx.req);
        const result = await transcribeAudio({
          audioUrl: fullUrl,
          language: "en",
          prompt: "Transcribe this family story recording",
        });

        if ("error" in result) {
          throw new Error(result.error);
        }
        if (!result.text?.trim()) throw new Error("Transcription returned no text");

        const updated = await updateChapter(chapter.id, {
          transcript: result.text,
          transcriptLanguage: result.language,
        });
        if (!updated) throw new Error("Transcript could not be saved. Please retry.");

        return updated;
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.id);
        if (!chapter) throw new Error("Chapter not found");
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deleteChapter(input.id);
        return { success: true } as const;
      }),

    // Save live speech-to-text transcript (from Web Speech API during recording)
    saveTranscript: protectedProcedure
      .input(z.object({
        chapterId: z.number(),
        transcript: z.string(),
      }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");

        const updated = await updateChapter(chapter.id, {
          transcript: input.transcript,
          transcriptLanguage: "en",
        });

        return updated;
      }),

    // AI-generate chapter title and summary from transcript
    generateTitleSummary: protectedProcedure
      .input(z.object({
        chapterId: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        if (!chapter.transcript) throw new Error("No transcript available. Transcribe the recording first.");

        const systemPrompt = `You are an expert book editor specializing in family legacy and memoir books. Your task is to analyze a transcribed oral history recording and generate a fitting chapter title and a brief, elegant summary suitable for printing in a premium hardcover legacy book. The title should be evocative and concise (max 60 characters). The summary should capture the emotional essence and key themes in 2-3 sentences (max 200 characters). Both should read as if written by a professional editor, not as AI output.`;

        const userPrompt = `Based on this transcribed family story, generate a chapter title and summary:

Interview prompt: ${chapter.promptText}

Transcript:
"${chapter.transcript}"

Return the result as a JSON object with this exact structure:
{"title": "the chapter title", "summary": "the brief summary"}`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "chapter_title_summary",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  title: { type: "string", description: "Evocative chapter title, max 60 characters" },
                  summary: { type: "string", description: "Brief summary, 2-3 sentences, max 200 characters" },
                },
                required: ["title", "summary"],
                additionalProperties: false,
              },
            },
          },
        });

        const rawContent = response.choices[0]?.message?.content;
        const content = typeof rawContent === "string" ? rawContent : "";
        if (!content) {
          throw new Error("AI generation failed. Please try again.");
        }

        let title: string;
        let summary: string;
        try {
          const parsed = JSON.parse(content);
          title = parsed.title || "";
          summary = parsed.summary || "";
        } catch {
          throw new Error("Failed to parse AI response. Please try again.");
        }

        if (!title || !summary) {
          throw new Error("AI generation returned empty results. Please try again.");
        }

        const updated = await updateChapter(chapter.id, {
          chapterTitle: title,
          chapterSummary: summary,
        });

        return updated;
      }),

    updateStoryMetadata: protectedProcedure
      .input(z.object({
        chapterId: z.number(),
        photoCaption: z.string().max(1500).nullable().optional(),
        storyLocation: z.string().max(255).nullable().optional(),
        storyYear: z.number().int().min(1800).max(2100).nullable().optional(),
        storyDateLabel: z.string().max(128).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return updateChapter(chapter.id, {
          photoCaption: input.photoCaption,
          storyLocation: input.storyLocation,
          storyYear: input.storyYear,
          storyDateLabel: input.storyDateLabel,
        });
      }),

    generateFollowUps: protectedProcedure
      .input(z.object({ chapterId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const chapter = await getChapterById(input.chapterId);
        if (!chapter) throw new Error("Chapter not found");
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        if (!chapter.transcript?.trim()) throw new Error("Add a transcript before requesting follow-up prompts.");

        const response = await invokeLLM({
          model: "gpt-5-mini",
          messages: [
            {
              role: "system",
              content: "You are a warm oral-history interviewer. Create gentle, specific follow-up questions that invite new detail without repeating the existing story. Avoid sensitive assumptions and do not ask more than one question at a time.",
            },
            {
              role: "user",
              content: `Original question: ${chapter.promptText}\n\nTranscript: ${chapter.transcript}\n\nReturn four distinct, concise follow-up questions tailored to this story.`,
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "story_follow_ups",
              strict: true,
              schema: {
                type: "object",
                properties: { questions: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 } },
                required: ["questions"],
                additionalProperties: false,
              },
            },
          },
        });
        const content = response.choices[0]?.message?.content;
        if (typeof content !== "string") throw new Error("AI generation failed. Please try again.");
        const parsed = JSON.parse(content) as { questions?: string[] };
        const questions = (parsed.questions ?? []).map(question => question.trim()).filter(Boolean).slice(0, 4);
        if (questions.length !== 4) throw new Error("AI generation returned incomplete suggestions. Please try again.");
        return { questions };
      }),
  }),

  // ─── Family timeline ───
  timeline: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getTimelineEntriesByProjectId(input.projectId);
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        chapterId: z.number().nullable().optional(),
        title: z.string().min(1).max(255),
        dateLabel: z.string().max(128).nullable().optional(),
        year: z.number().int().min(1800).max(2100).nullable().optional(),
        description: z.string().max(2000).nullable().optional(),
        sourceType: z.enum(["chapter", "memory", "manual"]).default("manual"),
        sortOrder: z.number().int().default(0),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        if (input.chapterId) {
          const chapter = await getChapterById(input.chapterId);
          if (!chapter || chapter.projectId !== input.projectId) throw new Error("Chapter not found in this project");
        }
        return createTimelineEntry(input);
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().min(1).max(255).optional(),
        dateLabel: z.string().max(128).nullable().optional(),
        year: z.number().int().min(1800).max(2100).nullable().optional(),
        description: z.string().max(2000).nullable().optional(),
        sortOrder: z.number().int().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const entry = await getTimelineEntryById(input.id);
        if (!entry) throw new Error("Timeline entry not found");
        const project = await getProjectById(entry.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        const { id, ...updates } = input;
        return updateTimelineEntry(id, updates);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const entry = await getTimelineEntryById(input.id);
        if (!entry) throw new Error("Timeline entry not found");
        const project = await getProjectById(entry.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deleteTimelineEntry(input.id);
        return { success: true } as const;
      }),
  }),

  // ─── Family collaboration ───
  collaborators: router({
    list: protectedProcedure.input(z.object({ projectId: z.number() })).query(async ({ ctx, input }) => {
      const project = await getProjectById(input.projectId, ctx.user.id);
      if (!project) throw new Error("Project not found");
      return getCollaboratorsByProjectId(input.projectId);
    }),
    suggestFromStories: protectedProcedure.input(z.object({ projectId: z.number() })).mutation(async ({ ctx, input }) => {
      const project = await getProjectById(input.projectId, ctx.user.id);
      if (!project) throw new Error("Project not found");
      const [chapters, currentCollaborators] = await Promise.all([
        getChaptersByProjectId(input.projectId),
        getCollaboratorsByProjectId(input.projectId),
      ]);
      const storyCorpus = chapters
        .filter(chapter => chapter.transcript?.trim())
        .map(chapter => `Story: ${chapter.chapterTitle || chapter.promptText}\nTranscript: ${chapter.transcript?.slice(0, 2500)}`)
        .join("\n\n")
        .slice(0, 16000);
      if (!storyCorpus) throw new Error("Add at least one transcript before asking for family invite suggestions.");

      const response = await invokeLLM({
        model: "gpt-5-mini",
        messages: [
          {
            role: "system",
            content: "You are a careful family-history assistant. Identify only people explicitly named in the supplied oral-history transcripts who may be helpful to invite to contribute a memory, photo, or context. Do not invent names, relationships, contact details, or sensitive facts. Exclude generic roles with no name, the current story teller if they are unclear, and existing collaborators. Keep explanations brief and cite the transcript context in plain language.",
          },
          {
            role: "user",
            content: `Existing collaborators: ${currentCollaborators.map(person => person.name).join(", ") || "None"}\n\nStories:\n${storyCorpus}\n\nSuggest up to 6 people to invite. Return only named people that are explicitly mentioned.`,
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "family_invite_suggestions",
            strict: true,
            schema: {
              type: "object",
              properties: {
                suggestions: {
                  type: "array",
                  maxItems: 6,
                  items: {
                    type: "object",
                    properties: {
                      name: { type: "string" },
                      relationshipHint: { type: "string" },
                      reason: { type: "string" },
                      suggestedRole: { type: "string", enum: ["viewer", "contributor", "editor"] },
                    },
                    required: ["name", "relationshipHint", "reason", "suggestedRole"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["suggestions"],
              additionalProperties: false,
            },
          },
        },
      });
      const content = response.choices[0]?.message?.content;
      if (typeof content !== "string") throw new Error("AI suggestions were unavailable. Please try again.");
      const parsed = JSON.parse(content) as { suggestions?: Array<{ name: string; relationshipHint: string; reason: string; suggestedRole: "viewer" | "contributor" | "editor" }> };
      const existingNames = new Set(currentCollaborators.map(person => person.name.trim().toLowerCase()));
      const suggestions = (parsed.suggestions ?? [])
        .filter(suggestion => suggestion.name?.trim() && !existingNames.has(suggestion.name.trim().toLowerCase()))
        .slice(0, 6);
      return { suggestions };
    }),
    create: protectedProcedure.input(z.object({
      projectId: z.number(), name: z.string().min(1).max(255), email: z.string().email().max(320).nullable().optional(), role: z.enum(["viewer", "contributor", "editor"]).default("contributor"),
    })).mutation(async ({ ctx, input }) => {
      const project = await getProjectById(input.projectId, ctx.user.id);
      if (!project) throw new Error("Project not found");
      return createCollaborator({ ...input, status: "invited" });
    }),
    update: protectedProcedure.input(z.object({ id: z.number(), name: z.string().min(1).max(255).optional(), email: z.string().email().max(320).nullable().optional(), role: z.enum(["viewer", "contributor", "editor"]).optional(), status: z.enum(["invited", "active"]).optional() })).mutation(async ({ ctx, input }) => {
      const collaborator = await getCollaboratorById(input.id);
      if (!collaborator) throw new Error("Collaborator not found");
      const project = await getProjectById(collaborator.projectId, ctx.user.id);
      if (!project) throw new Error("Not authorized");
      const { id, ...updates } = input;
      return updateCollaborator(id, updates);
    }),
    delete: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
      const collaborator = await getCollaboratorById(input.id);
      if (!collaborator) throw new Error("Collaborator not found");
      const project = await getProjectById(collaborator.projectId, ctx.user.id);
      if (!project) throw new Error("Not authorized");
      await deleteCollaborator(input.id);
      return { success: true } as const;
    }),
  }),

  contributionRequests: router({
    list: protectedProcedure.input(z.object({ projectId: z.number() })).query(async ({ ctx, input }) => {
      const project = await getProjectById(input.projectId, ctx.user.id);
      if (!project) throw new Error("Project not found");
      return getContributionRequestsByProjectId(input.projectId);
    }),
    create: protectedProcedure.input(z.object({ projectId: z.number(), collaboratorId: z.number().nullable().optional(), subject: z.string().min(1).max(255), instructions: z.string().max(3000).nullable().optional(), dueLabel: z.string().max(128).nullable().optional() })).mutation(async ({ ctx, input }) => {
      const project = await getProjectById(input.projectId, ctx.user.id);
      if (!project) throw new Error("Project not found");
      if (input.collaboratorId) {
        const collaborator = await getCollaboratorById(input.collaboratorId);
        if (!collaborator || collaborator.projectId !== input.projectId) throw new Error("Collaborator not found in this project");
      }
      return createContributionRequest({ ...input, status: "open" });
    }),
    update: protectedProcedure.input(z.object({ id: z.number(), subject: z.string().min(1).max(255).optional(), instructions: z.string().max(3000).nullable().optional(), dueLabel: z.string().max(128).nullable().optional(), status: z.enum(["open", "complete", "archived"]).optional() })).mutation(async ({ ctx, input }) => {
      const request = await getContributionRequestById(input.id);
      if (!request) throw new Error("Contribution request not found");
      const project = await getProjectById(request.projectId, ctx.user.id);
      if (!project) throw new Error("Not authorized");
      const { id, ...updates } = input;
      return updateContributionRequest(id, updates);
    }),
    delete: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
      const request = await getContributionRequestById(input.id);
      if (!request) throw new Error("Contribution request not found");
      const project = await getProjectById(request.projectId, ctx.user.id);
      if (!project) throw new Error("Not authorized");
      await deleteContributionRequest(input.id);
      return { success: true } as const;
    }),
  }),

  reactions: router({
    list: protectedProcedure.input(z.object({ projectId: z.number() })).query(async ({ ctx, input }) => {
      const project = await getProjectById(input.projectId, ctx.user.id);
      if (!project) throw new Error("Project not found");
      return getStoryReactionsByProjectId(input.projectId);
    }),
    create: protectedProcedure.input(z.object({ projectId: z.number(), chapterId: z.number(), authorName: z.string().min(1).max(255).optional(), reaction: z.enum(["heart", "joy", "thanks", "story"]).default("heart"), message: z.string().max(1500).nullable().optional() })).mutation(async ({ ctx, input }) => {
      const [project, chapter] = await Promise.all([getProjectById(input.projectId, ctx.user.id), getChapterById(input.chapterId)]);
      if (!project || !chapter || chapter.projectId !== input.projectId) throw new Error("Invalid project or story");
      return createStoryReaction({ projectId: input.projectId, chapterId: input.chapterId, authorName: input.authorName || ctx.user.name || "Family member", reaction: input.reaction, message: input.message });
    }),
    delete: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
      const reaction = await getStoryReactionById(input.id);
      if (!reaction) throw new Error("Reaction not found");
      const project = await getProjectById(reaction.projectId, ctx.user.id);
      if (!project) throw new Error("Not authorized");
      await deleteStoryReaction(input.id);
      return { success: true } as const;
    }),
  }),

  // ─── Book Pages (Layout Editor) ───
  bookPages: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getBookPagesByProjectId(input.projectId);
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        pageNumber: z.number().int().min(1),
        template: z.enum(["classic", "modern", "minimal", "story"]).optional(),
        chapterId: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return createBookPage({
          projectId: input.projectId,
          pageNumber: input.pageNumber,
          template: input.template,
          chapterId: input.chapterId,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        template: z.enum(["classic", "modern", "minimal", "story"]).optional(),
        chapterId: z.number().nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const page = await getBookPageById(input.id);
        if (!page) throw new Error("Page not found");
        const project = await getProjectById(page.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return updateBookPage(input.id, {
          template: input.template,
          chapterId: input.chapterId ?? undefined,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const page = await getBookPageById(input.id);
        if (!page) throw new Error("Page not found");
        const project = await getProjectById(page.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deleteBookPage(input.id);
        return { success: true } as const;
      }),
  }),

  // ─── Page Elements (Layout Editor) ───
  pageElements: router({
    list: protectedProcedure
      .input(z.object({ pageId: z.number() }))
      .query(async ({ ctx, input }) => {
        const page = await getBookPageById(input.pageId);
        if (!page) throw new Error("Page not found");
        const project = await getProjectById(page.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return getPageElementsByPageId(input.pageId);
      }),

    create: protectedProcedure
      .input(z.object({
        pageId: z.number(),
        type: z.enum(["image", "text", "qr_code"]),
        xPercent: z.number().int().min(0).max(100).optional(),
        yPercent: z.number().int().min(0).max(100).optional(),
        widthPercent: z.number().int().min(5).max(100).optional(),
        heightPercent: z.number().int().min(5).max(100).optional(),
        content: z.string().optional(),
        imageUrl: z.string().optional(),
        zIndex: z.number().int().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const page = await getBookPageById(input.pageId);
        if (!page) throw new Error("Page not found");
        const project = await getProjectById(page.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return createPageElement({
          pageId: input.pageId,
          type: input.type,
          xPercent: input.xPercent,
          yPercent: input.yPercent,
          widthPercent: input.widthPercent,
          heightPercent: input.heightPercent,
          content: input.content,
          imageUrl: input.imageUrl,
          zIndex: input.zIndex,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        xPercent: z.number().int().min(0).max(100).optional(),
        yPercent: z.number().int().min(0).max(100).optional(),
        widthPercent: z.number().int().min(5).max(100).optional(),
        heightPercent: z.number().int().min(5).max(100).optional(),
        content: z.string().optional(),
        imageUrl: z.string().optional(),
        zIndex: z.number().int().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const element = await getPageElementById(input.id);
        if (!element) throw new Error("Element not found");
        const page = await getBookPageById(element.pageId);
        if (!page) throw new Error("Page not found");
        const project = await getProjectById(page.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return updatePageElement(input.id, {
          xPercent: input.xPercent,
          yPercent: input.yPercent,
          widthPercent: input.widthPercent,
          heightPercent: input.heightPercent,
          content: input.content,
          imageUrl: input.imageUrl,
          zIndex: input.zIndex,
        });
      }),

      delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const element = await getPageElementById(input.id);
        if (!element) throw new Error("Element not found");
        const page = await getBookPageById(element.pageId);
        if (!page) throw new Error("Page not found");
        const project = await getProjectById(page.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deletePageElement(input.id);
        return { success: true } as const;
      }),
  }),

  // ─── Memories (written memories, photo-extracted, audio-extracted) ───
  memories: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getMemoriesByProjectId(input.projectId);
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        text: z.string().trim().min(1).max(5000),
        sourceType: z.enum(["written", "photo", "audio", "video"]).optional(),
        sourceChapterId: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        const sourceType = input.sourceType || "written";
        if (input.sourceChapterId !== undefined || sourceType !== "written") {
          const source = input.sourceChapterId !== undefined ? await getChapterById(input.sourceChapterId) : undefined;
          if (!source || source.projectId !== input.projectId) throw new Error("Source chapter does not belong to this project");
          if (sourceType === "photo" && !source.photoUrl) throw new Error("Source chapter has no photo");
          if ((sourceType === "audio" || sourceType === "video") && (!source.mediaUrl || source.mediaType !== sourceType)) {
            throw new Error("Source chapter has no matching recording");
          }
        }
        // Derived memories reference an existing asset; only original written stories add an entry.
        if (sourceType === "written") await assertEntryAllowance(ctx.user);

        // Save immediately with useful local keywords. AI enrichment is strictly optional.
        let keywords = fallbackKeywords(input.text);
        let memory = await createMemory({
          projectId: input.projectId,
          userId: ctx.user.id,
          text: input.text,
          keywords: JSON.stringify(keywords),
          sourceType,
          sourceChapterId: input.sourceChapterId,
        });
        if (!memory) throw new Error("Memory could not be saved. Please try again.");
        let keywordSource: "ai" | "fallback" = "fallback";
        let keywordError: string | null = null;
        try {
          const response = await invokeLLM({
            messages: [
              { role: "system", content: "You are a memory curator. Extract 3-8 meaningful keywords or short phrases from the given memory text that capture its essence. These will be used in a word cloud. Return only meaningful nouns, places, events, and emotional words — not common words." },
              { role: "user", content: `Extract keywords from this memory:\n\n"${input.text}"\n\nReturn as JSON: {"keywords": ["word1", "word2", ...]}` },
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "memory_keywords",
                strict: true,
                schema: {
                  type: "object",
                  properties: {
                    keywords: {
                      type: "array",
                      items: { type: "string" },
                    },
                  },
                  required: ["keywords"],
                  additionalProperties: false,
                },
              },
            },
          });
          const rawContent = response.choices[0]?.message?.content;
          const content = typeof rawContent === "string" ? rawContent : "";
          const parsed = JSON.parse(content);
          const aiKeywords = parseKeywords(parsed?.keywords);
          if (!aiKeywords.length) throw new Error("AI keyword extraction returned no usable keywords");
          const enriched = await updateMemory(memory.id, { keywords: JSON.stringify(aiKeywords) });
          if (!enriched) throw new Error("AI keywords could not be saved");
          memory = enriched;
          keywords = aiKeywords;
          keywordSource = "ai";
        } catch (err) {
          keywordError = optionalError(err, "AI keyword extraction failed");
          console.error("[Memory Keywords] AI extraction failed:", err);
        }

        return { memory, keywords, keywordSource, keywordError };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const memory = await getMemoryById(input.id);
        if (!memory) throw new Error("Memory not found");
        const project = await getProjectById(memory.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deleteMemory(input.id);
        return { success: true } as const;
      }),
  }),

  // ─── Mind Map (AI-generated subject nodes from photos and memories) ───
  mindMap: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getMindMapNodesByProjectId(input.projectId);
      }),

    // Generate mind map nodes from a photo using AI vision analysis
    generateFromPhoto: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        chapterId: z.number(),
        photoUrl: z.string(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        const chapter = await getChapterById(input.chapterId);
        if (!chapter || chapter.projectId !== input.projectId) throw new Error("Chapter does not belong to this project");

        const fullUrl = absoluteMediaUrl(input.photoUrl, ctx.req);

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: "You are a family memory analyst. Analyze the photo and identify subjects, events, places, time periods, and memories it could trigger. For each subject, provide a short label (like 'Zoo in 1997' or '1998 Pepsi Cup Soccer Championship'), a brief description, and a category. Generate 3-6 nodes that would help fill in content later or request mini-short recordings about each subject.",
            },
            {
              role: "user",
              content: [
                { type: "text", text: "Analyze this family photo and generate memory subjects for a mind map. Return as JSON." },
                { type: "image_url", image_url: { url: fullUrl, detail: "high" } },
              ],
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "photo_mind_map",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  nodes: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        label: { type: "string", description: "Short subject label like 'Zoo in 1997'" },
                        description: { type: "string", description: "Brief context about this subject" },
                        category: { type: "string", description: "Category like Childhood, Sports, Family, Travel" },
                      },
                      required: ["label", "description", "category"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["nodes"],
                additionalProperties: false,
              },
            },
          },
        });

        const rawContent = response.choices[0]?.message?.content;
        const content = typeof rawContent === "string" ? rawContent : "";
        if (!content) return { nodes: [] };

        try {
          const parsed = JSON.parse(content);
          const nodes = parsed.nodes || [];

          // Persist nodes to database with distributed positions
          const savedNodes = [];
          const angleStep = (2 * Math.PI) / Math.max(nodes.length, 1);
          for (let i = 0; i < nodes.length; i++) {
            const angle = i * angleStep;
            const radius = 35;
            const x = Math.round(50 + radius * Math.cos(angle));
            const y = Math.round(50 + radius * Math.sin(angle));
            const node = await createMindMapNode({
              projectId: input.projectId,
              label: nodes[i].label,
              description: nodes[i].description,
              category: nodes[i].category,
              sourceType: "photo",
              sourceChapterId: input.chapterId,
              xPercent: x,
              yPercent: y,
            });
            savedNodes.push(node);
          }

          // Also create a memory from the photo analysis
          const memoryText = nodes.map((n: any) => `${n.label}: ${n.description}`).join("; ");
          await createMemory({
            projectId: input.projectId,
            userId: ctx.user.id,
            text: memoryText,
            keywords: JSON.stringify(nodes.map((n: any) => n.label)),
            sourceType: "photo",
            sourceChapterId: input.chapterId,
          });

          return { nodes: savedNodes };
        } catch {
          return { nodes: [] };
        }
      }),

    // Generate mind map nodes from a written memory using AI
    generateFromMemory: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        memoryText: z.string().min(10).max(5000),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a family memory analyst. Analyze the written memory and identify specific subjects, events, places, and time periods it references. For each, provide a short label (like 'Summer at Grandma's House'), a brief description, and a category. Generate 2-5 nodes that could trigger additional stories or mini-short recordings." },
            { role: "user", content: `Analyze this memory and generate mind map subjects:\n\n"${input.memoryText}"\n\nReturn as JSON.` },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "memory_mind_map",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  nodes: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        label: { type: "string" },
                        description: { type: "string" },
                        category: { type: "string" },
                      },
                      required: ["label", "description", "category"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["nodes"],
                additionalProperties: false,
              },
            },
          },
        });

        const rawContent = response.choices[0]?.message?.content;
        const content = typeof rawContent === "string" ? rawContent : "";
        if (!content) return { nodes: [] };

        try {
          const parsed = JSON.parse(content);
          const nodes = parsed.nodes || [];
          const savedNodes = [];
          const angleStep = (2 * Math.PI) / Math.max(nodes.length, 1);
          for (let i = 0; i < nodes.length; i++) {
            const angle = i * angleStep;
            const radius = 30;
            const x = Math.round(50 + radius * Math.cos(angle));
            const y = Math.round(50 + radius * Math.sin(angle));
            const node = await createMindMapNode({
              projectId: input.projectId,
              label: nodes[i].label,
              description: nodes[i].description,
              category: nodes[i].category,
              sourceType: "memory",
              xPercent: x,
              yPercent: y,
            });
            savedNodes.push(node);
          }
          return { nodes: savedNodes };
        } catch {
          return { nodes: [] };
        }
      }),

    updateNode: protectedProcedure
      .input(z.object({
        id: z.number(),
        label: z.string().optional(),
        description: z.string().optional(),
        category: z.string().optional(),
        miniShortRequested: z.boolean().optional(),
        xPercent: z.number().int().optional(),
        yPercent: z.number().int().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const node = await getMindMapNodeById(input.id);
        if (!node) throw new Error("Mind map node not found");
        const project = await getProjectById(node.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return updateMindMapNode(input.id, {
          label: input.label,
          description: input.description,
          category: input.category,
          miniShortRequested: input.miniShortRequested,
          xPercent: input.xPercent,
          yPercent: input.yPercent,
        });
      }),

    deleteNode: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const node = await getMindMapNodeById(input.id);
        if (!node) throw new Error("Mind map node not found");
        const project = await getProjectById(node.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deleteMindMapNode(input.id);
        return { success: true } as const;
      }),
  }),

  // ─── Family-member tags ───
  familyMembers: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getFamilyMembersByProjectId(input.projectId);
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        name: z.string().min(1).max(255),
        relationship: z.string().max(128).optional(),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return createFamilyMember({
          projectId: input.projectId,
          name: input.name,
          relationship: input.relationship,
          color: input.color,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().min(1).max(255).optional(),
        relationship: z.string().max(128).nullable().optional(),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const member = await getFamilyMemberById(input.id);
        if (!member) throw new Error("Family member not found");
        const project = await getProjectById(member.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return updateFamilyMember(input.id, {
          name: input.name,
          relationship: input.relationship,
          color: input.color,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const member = await getFamilyMemberById(input.id);
        if (!member) throw new Error("Family member not found");
        const project = await getProjectById(member.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        await deleteFamilyMember(input.id);
        return { success: true } as const;
      }),
  }),

  chapterTags: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        return getChapterTagsWithMembersByProjectId(input.projectId);
      }),

    create: protectedProcedure
      .input(z.object({
        chapterId: z.number(),
        personId: z.number(),
        assetType: z.enum(["photo", "media", "both"]).default("both"),
      }))
      .mutation(async ({ ctx, input }) => {
        const [chapter, member] = await Promise.all([
          getChapterById(input.chapterId),
          getFamilyMemberById(input.personId),
        ]);
        if (!chapter || !member || chapter.projectId !== member.projectId) {
          throw new Error("Invalid chapter or family member");
        }
        const project = await getProjectById(chapter.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return createChapterPersonTag({
          chapterId: input.chapterId,
          personId: input.personId,
          assetType: input.assetType,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        // Resolve the tag through project-scoped data before deleting it.
        const projects = await getProjectsByUserId(ctx.user.id);
        for (const project of projects) {
          const tags = await getChapterTagsWithMembersByProjectId(project.id);
          if (tags.some(tag => tag.id === input.id)) {
            await deleteChapterPersonTag(input.id);
            return { success: true } as const;
          }
        }
        throw new Error("Tag not found");
      }),
  }),

  // ─── Revocable private family sharing ───
  shareLinks: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        const links = await getShareLinksByProjectId(input.projectId);
        return Promise.all(links.map(async link => ({
          ...link,
          chapterIds: await getShareLinkChapterIds(link.id),
        })));
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        chapterIds: z.array(z.number()).min(1),
        label: z.string().max(255).optional(),
        includeMemoryLane: z.boolean().default(true),
        expiresInDays: z.number().int().min(1).max(365).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        if (project.privacyMode !== "invite_only" || !project.privateSharingEnabled) {
          throw new Error("Set this project to Invite Only and enable private sharing before creating a family link");
        }
        const projectChapters = await getChaptersByProjectId(input.projectId);
        const validIds = new Set(projectChapters.map(chapter => chapter.id));
        if (input.chapterIds.some(id => !validIds.has(id))) {
          throw new Error("A selected story does not belong to this project");
        }
        const expiresAt = input.expiresInDays
          ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
          : undefined;
        return createShareLink({
          projectId: input.projectId,
          createdByUserId: ctx.user.id,
          token: nanoid(40),
          label: input.label,
          includeMemoryLane: input.includeMemoryLane,
          expiresAt,
        }, input.chapterIds);
      }),

    revoke: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const link = await getShareLinkById(input.id);
        if (!link) throw new Error("Share link not found");
        const project = await getProjectById(link.projectId, ctx.user.id);
        if (!project) throw new Error("Not authorized");
        return revokeShareLink(input.id);
      }),
  }),

  shared: router({
    view: publicProcedure
      .input(z.object({ token: z.string().min(20).max(128) }))
      .query(async ({ input }) => {
        const link = await getShareLinkByToken(input.token);
        const expired = link?.expiresAt && link.expiresAt.getTime() < Date.now();
        if (!link || link.revokedAt || expired) {
          throw new Error("This private family link is no longer available");
        }

        const [project, chapterIds] = await Promise.all([
          getProjectForPublicShare(link.projectId),
          getShareLinkChapterIds(link.id),
        ]);
        if (!project || project.privacyMode !== "invite_only" || !project.privateSharingEnabled) {
          throw new Error("This private family link is no longer available");
        }

        const allChapters = await getChaptersByProjectId(link.projectId);
        const selectedChapters = allChapters.filter(chapter => chapterIds.includes(chapter.id));
        const sharedStories = await Promise.all(selectedChapters.map(async chapter => ({
          id: chapter.id,
          promptText: chapter.promptText,
          chapterTitle: chapter.chapterTitle,
          chapterSummary: chapter.chapterSummary,
          transcript: chapter.transcript,
          photoCaption: chapter.photoCaption,
          mediaType: chapter.mediaType,
          durationSeconds: chapter.durationSeconds,
          photoUrl: chapter.photoKey ? await storageGetSignedUrl(chapter.photoKey) : null,
          mediaUrl: chapter.mediaKey ? await storageGetSignedUrl(chapter.mediaKey) : null,
        })));

        let words: Array<{ text: string; count: number }> = [];
        if (link.includeMemoryLane) {
          const [memories, nodes] = await Promise.all([
            getMemoriesByProjectId(link.projectId),
            getMindMapNodesByProjectId(link.projectId),
          ]);
          const counts: Record<string, number> = Object.create(null);
          for (const memory of memories) {
            for (const keyword of storedKeywords(memory.keywords)) {
              const normalized = keyword.toLowerCase();
              counts[normalized] = (counts[normalized] || 0) + 1;
            }
          }
          for (const node of nodes) {
            const label = node.label.trim().toLowerCase();
            if (label) counts[label] = (counts[label] || 0) + 2;
          }
          words = Object.entries(counts)
            .map(([text, count]) => ({ text, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 60);
        }

        return {
          project: { title: project.title, recipientName: project.recipientName },
          shareLabel: link.label,
          includeMemoryLane: link.includeMemoryLane,
          stories: sharedStories,
          words,
        };
      }),
  }),

  // ─── Word Cloud (aggregated from memories and mind map nodes) ───
  wordCloud: router({
    get: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");

        const [allMemories, allNodes, chapters] = await Promise.all([
          getMemoriesByProjectId(input.projectId),
          getMindMapNodesByProjectId(input.projectId),
          getChaptersByProjectId(input.projectId),
        ]);
        const recordedChapters = chapters.filter(chapter => Boolean(chapter.mediaUrl));

        // Aggregate keywords from memories
        const wordCounts: Record<string, number> = Object.create(null);
        for (const mem of allMemories) {
          const savedKeywords = storedKeywords(mem.keywords);
          for (const kw of savedKeywords.length ? savedKeywords : fallbackKeywords(mem.text)) {
            const normalized = kw.toLowerCase();
            wordCounts[normalized] = (wordCounts[normalized] || 0) + 1;
          }
        }

        // A recording participates immediately, even when transcription is unavailable.
        // Read existing metadata only; never create a second, separately counted story.
        for (const chapter of chapters.filter(chapter => chapter.mediaUrl || chapter.photoCaption?.trim())) {
          const text = [chapter.chapterTitle, chapter.chapterSummary, chapter.promptText, chapter.photoCaption, chapter.transcript].filter(Boolean).join(" ");
          for (const keyword of fallbackKeywords(text)) {
            wordCounts[keyword] = (wordCounts[keyword] || 0) + 1;
          }
        }

        // Add labels from mind map nodes
        for (const node of allNodes) {
          const label = node.label.trim().toLowerCase();
          if (label) {
            wordCounts[label] = (wordCounts[label] || 0) + 2; // nodes weigh more
          }
          if (node.category) {
            const cat = node.category.trim().toLowerCase();
            if (cat) {
              wordCounts[cat] = (wordCounts[cat] || 0) + 1;
            }
          }
        }

        // Convert to array and sort by count
        const words = Object.entries(wordCounts)
          .map(([text, count]) => ({ text, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 60);

        return { words, totalMemories: allMemories.length, totalNodes: allNodes.length, totalRecordings: recordedChapters.length };
      }),

    // Generate an AI interview prompt from a word cloud keyword
    generatePrompt: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        keyword: z.string().min(1).max(200),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");

        // Gather context: find memories and mind map nodes related to this keyword
        const allMemories = await getMemoriesByProjectId(input.projectId);
        const allNodes = await getMindMapNodesByProjectId(input.projectId);

        // Find related memories (those whose text or keywords contain the keyword)
        const relatedMemories = allMemories.filter(m => {
          if (m.text.toLowerCase().includes(input.keyword.toLowerCase())) return true;
          return storedKeywords(m.keywords).some(keyword => keyword.toLowerCase().includes(input.keyword.toLowerCase()));
        });

        // Find related mind map nodes
        const relatedNodes = allNodes.filter(n =>
          n.label.toLowerCase().includes(input.keyword.toLowerCase()) ||
          (n.description?.toLowerCase().includes(input.keyword.toLowerCase()) ?? false)
        );

        // Build context for the AI
        const memoryContext = relatedMemories.slice(0, 3).map(m => m.text).join("\n- ");
        const nodeContext = relatedNodes.slice(0, 3).map(n => `${n.label}: ${n.description || ""}`).join("\n- ");

        const recipientName = project.recipientName || "your loved one";

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: "You are a warm, empathetic family interviewer. Given a keyword from a family's memory cloud and any related context, generate a single open-ended interview question that would help elicit a rich, detailed story about that specific memory or topic. The question should be personal, inviting, and easy for an elderly person to answer. Return only the question text, no JSON.",
            },
            {
              role: "user",
              content: `Family member: ${recipientName}\nKeyword from memory cloud: "${input.keyword}"\n\nRelated memories:\n- ${memoryContext || "(none yet)"}\n\nRelated mind map subjects:\n- ${nodeContext || "(none yet)"}\n\nGenerate one warm, specific interview question about "${input.keyword}" that would help ${recipientName} share a detailed story.`,
            },
          ],
        });

        const rawContent = response.choices[0]?.message?.content;
        const promptText = typeof rawContent === "string" ? rawContent.trim() : "";

        if (!promptText) {
          throw new Error("Failed to generate interview prompt");
        }

        return { prompt: promptText, keyword: input.keyword };
      }),
  }),
});

/**
 * Generate a QR code as an SVG string using the qrcode library.
 */
async function generateQrSvg(data: string): Promise<string> {
  return QRCode.toString(data, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 1,
    width: 256,
  });
}

export type AppRouter = typeof appRouter;
