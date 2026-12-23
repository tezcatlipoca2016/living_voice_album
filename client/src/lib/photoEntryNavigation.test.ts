import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PhotoStoryFlowProps } from "@/components/PhotoStoryFlow";
import {
  dashboardAfterLogin,
  initialDashboardView,
  isPhotoEntry,
  PHOTO_ENTRY_PATH,
  PHOTO_LOGIN_PATH,
} from "./photoEntryNavigation";
import Dashboard from "@/pages/Dashboard";
import Home from "@/pages/Home";

const mocks = vi.hoisted(() => ({
  user: { id: 5, role: "user", name: "Family" } as {
    id: number;
    role: string;
    name: string;
  } | null,
  projects: [] as Array<{ id: number; title: string }>,
  listError: false,
  listLoading: false,
  createProject: vi.fn(),
  setProjects: vi.fn(),
  invalidateProjects: vi.fn(),
  photoProps: undefined as PhotoStoryFlowProps | undefined,
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: mocks.user, loading: false }),
}));
vi.mock("@/components/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) =>
    React.createElement("main", {}, children),
}));
vi.mock("@/components/PublicLayout", () => ({
  PublicLayout: ({ children }: { children: React.ReactNode }) =>
    React.createElement("main", {}, children),
}));
vi.mock("wouter", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => React.createElement("a", { href, ...props }, children),
}));
vi.mock("@/components/RecordingRecoveryPanel", () => ({
  RecordingRecoveryPanel: () => null,
}));
vi.mock("@/components/PhotoStoryFlow", () => ({
  PhotoStoryFlow: (props: PhotoStoryFlowProps) => {
    mocks.photoProps = props;
    return React.createElement(
      "section",
      { "aria-label": "Photo stories" },
      React.createElement("button", {}, "Upload a Photo")
    );
  },
}));
vi.mock("@/lib/trpc", () => {
  const emptyQuery = () => ({
    data: [],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  const mutation = () => ({
    mutateAsync: vi.fn(),
    mutate: vi.fn(),
    isPending: false,
  });
  return {
    trpc: {
      useUtils: () => ({
        projects: {
          list: {
            setData: mocks.setProjects,
            invalidate: mocks.invalidateProjects,
          },
        },
        chapters: {
          list: { fetch: vi.fn(), setData: vi.fn(), invalidate: vi.fn() },
        },
      }),
      projects: {
        list: {
          useQuery: () => ({
            data: mocks.projects,
            isLoading: mocks.listLoading,
            isError: mocks.listError,
            isSuccess: !mocks.listLoading && !mocks.listError,
            error: { message: "offline" },
            refetch: vi.fn(),
          }),
        },
        create: {
          useMutation: () => ({
            ...mutation(),
            mutateAsync: mocks.createProject,
          }),
        },
      },
      chapters: {
        list: { useQuery: emptyQuery },
        create: { useMutation: mutation },
      },
      prompts: { list: { useQuery: emptyQuery } },
      customPrompts: { list: { useQuery: emptyQuery } },
    },
  };
});

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("window", { location: { search: "?start=photo" } });
  mocks.user = { id: 5, role: "user", name: "Family" };
  mocks.projects = [];
  mocks.listError = false;
  mocks.listLoading = false;
  mocks.photoProps = undefined;
  mocks.createProject.mockReset();
  mocks.setProjects.mockReset();
  mocks.invalidateProjects.mockReset();
  mocks.createProject.mockResolvedValue({
    id: 44,
    title: "Our Family Memories",
  });
});
afterEach(() => vi.unstubAllGlobals());

function renderDashboard() {
  const html = renderToStaticMarkup(React.createElement(Dashboard));
  return { html, props: mocks.photoProps! };
}

describe("safe photo entry routing", () => {
  it("retains only the supported photo destination after sign-in", () => {
    expect(dashboardAfterLogin("?start=photo")).toBe(PHOTO_ENTRY_PATH);
    expect(PHOTO_LOGIN_PATH).toBe("/login?start=photo");
    expect(
      dashboardAfterLogin("?start=photo&redirect=https://example.org")
    ).toBe(PHOTO_ENTRY_PATH);
  });
  it.each([
    "",
    "?redirect=https://example.org",
    "?next=//example.org",
    "?start=https://example.org",
    "?start=/dashboard?start=photo",
    "?start=PHOTO",
  ])("ignores arbitrary or unsupported destinations: %s", search => {
    expect(dashboardAfterLogin(search)).toBe("/dashboard");
    expect(isPhotoEntry(search)).toBe(false);
  });
  it("defaults family accounts to photos and preserves the advanced overview preference", () => {
    expect(initialDashboardView("", true)).toBe("photos");
    expect(initialDashboardView("", false)).toBe("overview");
    expect(initialDashboardView("?start=photo", false)).toBe("photos");
  });
});

describe("photo-first pages with mocked persistence", () => {
  it("links every homepage Upload a Photo CTA directly to the photo entry URL", () => {
    const html = renderToStaticMarkup(React.createElement(Home));
    expect(html.match(/href="\/dashboard\?start=photo"/g)).toHaveLength(3);
    expect(html).toContain("Upload a photo.");
    expect(html).toContain("Tell Its Story");
    expect(html).not.toContain("Start Your Family Legacy");
  });
  it("shows the upload flow immediately with no book and creates nothing during rendering", () => {
    const { html, props } = renderDashboard();
    expect(html).toContain("Upload a Photo");
    expect(html).toContain("All books");
    expect(html).toContain("Tell a Story");
    expect(html).toContain("Advanced tools");
    expect(html).not.toContain("Book Title");
    expect(props.projectId).toBeUndefined();
    expect(props.loading).toBe(false);
    expect(mocks.createProject).not.toHaveBeenCalled();
  });
  it("guards private saving with a sign-in link retaining the photo destination", () => {
    mocks.user = null;
    const { html } = renderDashboard();
    expect(html).toContain('href="/login?start=photo"');
    expect(html).toContain("Sign in to save photos");
    expect(mocks.photoProps).toBeUndefined();
    expect(mocks.createProject).not.toHaveBeenCalled();
  });
  it("chooses an existing first book without creating a new one", async () => {
    mocks.projects = [{ id: 9, title: "Existing family book" }];
    const { props } = renderDashboard();
    expect(await props.ensureProject!()).toBe(9);
    expect(mocks.createProject).not.toHaveBeenCalled();
  });
  it("creates the default book only on explicit upload and retains its ID for upload retries", async () => {
    const { props } = renderDashboard();
    expect(mocks.createProject).not.toHaveBeenCalled();
    expect(await props.ensureProject!()).toBe(44);
    expect(await props.ensureProject!()).toBe(44);
    expect(mocks.createProject).toHaveBeenCalledOnce();
    expect(mocks.createProject).toHaveBeenCalledWith({
      title: "Our Family Memories",
    });
    expect(mocks.setProjects).toHaveBeenCalledOnce();
    const updater = mocks.setProjects.mock.calls[0][1];
    expect(updater([])).toEqual([{ id: 44, title: "Our Family Memories" }]);
    expect(updater([{ id: 44, title: "Our Family Memories" }])).toHaveLength(1);
  });
  it("coalesces concurrent explicit calls into one book creation", async () => {
    const { props } = renderDashboard();
    expect(
      await Promise.all([props.ensureProject!(), props.ensureProject!()])
    ).toEqual([44, 44]);
    expect(mocks.createProject).toHaveBeenCalledOnce();
  });
  it("never mistakes a failed projects query for an empty account", async () => {
    mocks.listError = true;
    const { props } = renderDashboard();
    expect(props.error).toContain("Could not load your books");
    await expect(props.ensureProject!()).rejects.toThrow(
      "Could not load your books"
    );
    expect(mocks.createProject).not.toHaveBeenCalled();
  });
  it("waits for a successful project list before creating anything", async () => {
    mocks.listLoading = true;
    const { props } = renderDashboard();
    expect(props.loading).toBe(true);
    await expect(props.ensureProject!()).rejects.toThrow("still loading");
    expect(mocks.createProject).not.toHaveBeenCalled();
  });
  it("leaves the upload flow available to retry a failed book creation", async () => {
    mocks.createProject.mockRejectedValueOnce(new Error("offline"));
    const { props } = renderDashboard();
    await expect(props.ensureProject!()).rejects.toThrow("offline");
    expect(await props.ensureProject!()).toBe(44);
    expect(await props.ensureProject!()).toBe(44);
    expect(mocks.createProject).toHaveBeenCalledTimes(2);
  });
});
