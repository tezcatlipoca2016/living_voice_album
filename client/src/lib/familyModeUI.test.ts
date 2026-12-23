import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyRecordingMode } from "@/components/FamilyRecordingMode";
import { RecordingPortal } from "@/components/RecordingPortal";
import { PhotoStoryFlow } from "@/components/PhotoStoryFlow";

const mocks = vi.hoisted(() => ({
  createChapter: vi.fn(),
  state: "idle",
  draftStatus: "idle",
  draftError: null as string | null,
}));
vi.mock("@/lib/trpc", () => {
  const mutation = () => ({
    mutateAsync: vi.fn(),
    mutate: vi.fn(),
    isPending: false,
    data: undefined,
  });
  return {
    trpc: {
      useUtils: () => ({
        chapters: { list: { fetch: vi.fn(), setData: vi.fn() } },
      }),
      chapters: {
        create: {
          useMutation: () => ({
            ...mutation(),
            mutateAsync: mocks.createChapter,
          }),
        },
        uploadRecording: { useMutation: mutation },
        updatePhoto: { useMutation: mutation },
        saveTranscript: { useMutation: mutation },
        updateStoryMetadata: { useMutation: mutation },
        transcribe: { useMutation: mutation },
        generateTitleSummary: { useMutation: mutation },
      },
    },
  };
});
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 5 } }),
}));
vi.mock("@/hooks/useMediaRecorder", () => ({
  useMediaRecorder: () => ({
    state: mocks.state,
    error: null,
    durationSeconds: 12,
    stream: null,
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    resetRecording: vi.fn(),
    draftStatus: mocks.draftStatus,
    draftError: mocks.draftError,
    markDraftSaved: vi.fn(),
    discardDraft: vi.fn(),
  }),
}));
vi.mock("@/hooks/useSpeechRecognition", () => ({
  useSpeechRecognition: () => ({
    finalTranscript: "A live family story",
    interimTranscript: "",
    isSupported: true,
    isListening: false,
    stop: vi.fn(),
    start: vi.fn(),
    reset: vi.fn(),
  }),
}));
vi.mock("@/components/StoryContextEditor", () => ({
  StoryContextEditor: () =>
    React.createElement("div", {}, "Advanced chapter details"),
}));
vi.mock("@/components/FollowUpPrompts", () => ({
  FollowUpPrompts: () =>
    React.createElement("div", {}, "Advanced follow-up prompts"),
}));
vi.mock("@/components/BookFlipbookPreview", () => ({
  BookFlipbookPreview: () =>
    React.createElement("div", {}, "Existing book preview"),
}));

const chapter = {
  id: 12,
  promptText: "What was your childhood home like?",
  slotNumber: 1,
  photoUrl: null,
  mediaUrl: null,
  mediaType: null,
  durationSeconds: null,
  qrCodeUrl: null,
  transcript: null,
  transcriptLanguage: null,
  chapterTitle: null,
  chapterSummary: null,
  photoCaption: null,
  storyLocation: null,
  storyYear: null,
  storyDateLabel: null,
  status: "empty" as const,
};
const props = {
  project: {
    id: 7,
    title: "Our Family",
    recipientName: null,
    coverTheme: "heritage",
    dedicationTitle: null,
    dedicationText: null,
  },
  chapters: [chapter],
  loading: false,
  prompts: [],
  onChaptersUpdated: vi.fn(),
  onBusyChange: vi.fn(),
  onRetry: vi.fn(),
};
const portalProps = {
  projectId: 7,
  chapters: [chapter],
  onChaptersUpdated: vi.fn(),
};

beforeEach(() => {
  // This repository's test transform uses the classic JSX runtime.
  vi.stubGlobal("React", React);
  mocks.state = "idle";
  mocks.draftStatus = "idle";
  mocks.draftError = null;
  mocks.createChapter.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("family recording UI", () => {
  it("starts the photo flow with upload, without question or book-name setup", () => {
    const html = renderToStaticMarkup(
      React.createElement(PhotoStoryFlow, {
        chapters: [],
        onBusyChange: vi.fn(),
        onChaptersUpdated: vi.fn(),
      })
    );
    expect(html).toContain("Upload a photo. Tell its story.");
    expect(html).toContain("Upload a Photo");
    expect(html).toContain('type="file"');
    expect(html).not.toContain("Which story is this photo for?");
    expect(html).not.toContain("Book Title");
    expect(mocks.createChapter).not.toHaveBeenCalled();
  });
  it("keeps a selected photo visible with both story choices and optional questions", () => {
    const html = renderToStaticMarkup(
      React.createElement(PhotoStoryFlow, {
        projectId: 7,
        chapters: [{ ...chapter, photoUrl: "/family.png" }],
        initialChapterId: chapter.id,
        onBusyChange: vi.fn(),
        onChaptersUpdated: vi.fn(),
      })
    );
    expect(html).toContain('src="/family.png"');
    expect(html).toContain("Speak about it");
    expect(html).toContain("Type its story");
    expect(html).toContain("Who is in this photo");
    expect(html).toContain("Or ask your own question");
    expect(mocks.createChapter).not.toHaveBeenCalled();
  });
  it("shows the photo-story recorder without duplicate photo upload or chapter setup", () => {
    const html = renderToStaticMarkup(
      React.createElement(RecordingPortal, {
        ...portalProps,
        simplified: true,
        photoStory: true,
      })
    );
    expect(html).toContain("Press to Start Talking");
    expect(html).not.toContain("Upload Photo");
    expect(html).not.toContain("Story Prompt");
    expect(html).not.toContain("More options");
  });
  it("offers exactly the three primary family choices with large controls, without creating chapters", () => {
    const html = renderToStaticMarkup(
      React.createElement(FamilyRecordingMode, props)
    );
    expect(html).toContain("Tell a Story");
    expect(html).toContain("Add a Photo");
    expect(html).toContain("Read Our Book");
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).toContain("min-h-48");
    expect(html).not.toContain("AI Generator");
    expect(mocks.createChapter).not.toHaveBeenCalled();
  });
  it("shows a loading state, not the recording controls, while chapters are loading", () => {
    const html = renderToStaticMarkup(
      React.createElement(FamilyRecordingMode, { ...props, loading: true })
    );
    expect(html).toContain("Loading your family");
    expect(html).not.toContain("Press to Start Talking");
    expect(mocks.createChapter).not.toHaveBeenCalled();
  });
  it("shows a retry action instead of an empty or broken recorder on loading failure", () => {
    const html = renderToStaticMarkup(
      React.createElement(FamilyRecordingMode, { ...props, error: "offline" })
    );
    expect(html).toContain("Could not load your stories: offline");
    expect(html).toContain("Try Again");
    expect(html).not.toContain("Press to Start Talking");
  });
  it("preserves the exact start CTA and one question while keeping advanced tools behind More options", () => {
    const html = renderToStaticMarkup(
      React.createElement(RecordingPortal, { ...portalProps, simplified: true })
    );
    expect(html).toContain("Press to Start Talking");
    expect(html).toContain(chapter.promptText);
    expect(html).toContain("More options");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Previous prompt");
    expect(html).not.toContain("Audio Only");
    expect(html).not.toContain("Live Transcript");
    expect(html).not.toContain("Advanced chapter details");
  });
  it("leaves the existing full portal tools available to advanced users", () => {
    const html = renderToStaticMarkup(
      React.createElement(RecordingPortal, portalProps)
    );
    expect(html).toContain("Audio Only");
    expect(html).toContain("Video");
    expect(html).toContain("Live Transcript");
    expect(html).toContain("Advanced chapter details");
    expect(html).toContain("Previous prompt");
  });
  it("photo action opens the real photo input/upload controls, not a microphone or placeholder", () => {
    const html = renderToStaticMarkup(
      React.createElement(RecordingPortal, {
        ...portalProps,
        simplified: true,
        initialAction: "photo",
      })
    );
    expect(html).toContain("Upload Photo");
    expect(html).toContain('type="file"');
    expect(html).toContain('accept="image/*"');
    expect(html).not.toContain("Press to Start Talking");
    expect(html).not.toContain("Advanced chapter details");
  });
  it("shows recording and stop state in place of the start CTA", () => {
    mocks.state = "recording";
    const html = renderToStaticMarkup(
      React.createElement(RecordingPortal, { ...portalProps, simplified: true })
    );
    expect(html).toContain("Recording your voice");
    expect(html).toContain("Press to Stop");
    expect(html).not.toContain("Press to Start Talking");
  });
  it("warns visibly when on-device recovery storage is unavailable", () => {
    mocks.draftStatus = "unavailable";
    mocks.draftError = "Storage is full.";
    const html = renderToStaticMarkup(
      React.createElement(RecordingPortal, { ...portalProps, simplified: true })
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("On-device recovery is unavailable.");
    expect(html).toContain("Storage is full.");
    expect(html).toContain("download a backup");
  });
});
