import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { RecordingPortal } from "@/components/RecordingPortal";
import { MediaStatusTracker } from "@/components/MediaStatusTracker";
import { CustomPromptManager } from "@/components/CustomPromptManager";
import { AIPromptGenerator } from "@/components/AIPromptGenerator";
import { BookLayoutEditor } from "@/components/BookLayoutEditor";
import { PhotoMindMap } from "@/components/PhotoMindMap";
import { MemoryLane } from "@/components/MemoryLane";
import { FamilyTimeline } from "@/components/FamilyTimeline";
import { BookProductionStudio } from "@/components/BookProductionStudio";
import { BookFlipbookPreview } from "@/components/BookFlipbookPreview";
import { CollaborationHub } from "@/components/CollaborationHub";
import { ProjectTrustCenter } from "@/components/ProjectTrustCenter";
import { FirstBookGuide } from "@/components/FirstBookGuide";
import { ExportCenter } from "@/components/ExportCenter";
import { ShareCenter } from "@/components/ShareCenter";
import { TagManager } from "@/components/TagManager";
import { AdminAccountDashboard } from "@/components/AdminAccountDashboard";
import { FamilyRecordingMode } from "@/components/FamilyRecordingMode";
import { PhotoStoryFlow } from "@/components/PhotoStoryFlow";
import { RecordingRecoveryPanel } from "@/components/RecordingRecoveryPanel";
import {
  readFamilyModePreference,
  saveFamilyModePreference,
} from "@/lib/familyMode";
import {
  initialDashboardView,
  isPhotoEntry,
  PHOTO_LOGIN_PATH,
} from "@/lib/photoEntryNavigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { nextChapterSlot } from "@/lib/quickRecording";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  BookHeart,
  Mic,
  LayoutGrid,
  Plus,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  MessageCircle,
  Sparkles,
  Layout,
  Brain,
  Cloud,
  CalendarDays,
  FileHeart,
  UsersRound,
  ShieldCheck,
  Download,
  Share2,
  Tags,
  Camera,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";

type View =
  | "photos"
  | "overview"
  | "record"
  | "tracker"
  | "prompts"
  | "ai"
  | "layout"
  | "mindmap"
  | "memory"
  | "timeline"
  | "production"
  | "collaborate"
  | "reliability"
  | "export"
  | "sharing"
  | "people"
  | "admin";

export default function Dashboard() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>("photos");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    null
  );
  const [showNewProject, setShowNewProject] = useState(false);
  const [showPhotoBook, setShowPhotoBook] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [newProjectRecipient, setNewProjectRecipient] = useState("");

  const [familyMode, setFamilyMode] = useState(true);
  useEffect(() => {
    if (user) {
      const family =
        isPhotoEntry(window.location.search) ||
        readFamilyModePreference(user.id);
      setFamilyMode(family);
      setView(initialDashboardView(window.location.search, family));
    }
  }, [user?.id]);
  const utils = trpc.useUtils();
  const [selectedChapterId, setSelectedChapterId] = useState<
    number | undefined
  >();
  const [showNewEntry, setShowNewEntry] = useState(false);
  const [newEntryPrompt, setNewEntryPrompt] = useState(
    "Tell us about a memory you would like your family to always remember."
  );
  const [recordingBusy, setRecordingBusy] = useState(false);
  const recordingBusyRef = useRef(false);
  const captureBusyRef = useRef(false);
  const recoveryBusyRef = useRef(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const creatingEntryRef = useRef(false);
  const photoProjectIdRef = useRef<number | null>(null);
  const creatingPhotoProjectRef = useRef<Promise<number> | null>(null);
  const handleBusyChange = useCallback((busy: boolean) => {
    captureBusyRef.current = busy;
    recordingBusyRef.current = busy || recoveryBusyRef.current;
    setRecordingBusy(recordingBusyRef.current);
  }, []);
  const handleRecoveryBusyChange = useCallback((busy: boolean) => {
    recoveryBusyRef.current = busy;
    setRecoveryBusy(busy);
    recordingBusyRef.current = busy || captureBusyRef.current;
    setRecordingBusy(recordingBusyRef.current);
  }, []);
  const navigateView = useCallback((next: View) => {
    if (recordingBusyRef.current) {
      toast.info(
        "Save or discard your photo, story edits, or recording before leaving this view."
      );
      return;
    }
    setView(next);
  }, []);
  const changeMode = (family: boolean) => {
    if (recordingBusyRef.current) {
      toast.info(
        "Save or discard your photo, story edits, or recording before switching modes."
      );
      return;
    }
    setFamilyMode(family);
    if (family) setView("photos");
    setShowNewEntry(false);
    if (user && !saveFamilyModePreference(user.id, family)) {
      toast.info(
        "Your mode has changed. This browser could not remember your preference for next time."
      );
    }
  };

  useEffect(() => {
    if (!recordingBusy) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [recordingBusy]);

  const projectsQuery = trpc.projects.list.useQuery(undefined, {
    enabled: Boolean(user),
  });
  const chaptersQuery = trpc.chapters.list.useQuery(
    { projectId: selectedProjectId! },
    { enabled: Boolean(user) && selectedProjectId !== null }
  );
  const promptsQuery = trpc.prompts.list.useQuery();
  const customPromptsQuery = trpc.customPrompts.list.useQuery(undefined, {
    enabled: Boolean(user),
  });
  const createProjectMutation = trpc.projects.create.useMutation({
    onSuccess: project => {
      toast.success("Project created! Let's start recording.");
      setShowNewProject(false);
      setNewProjectTitle("");
      setNewProjectRecipient("");
      projectsQuery.refetch();
      if (project) {
        setSelectedProjectId(project.id);
        setSelectedChapterId(undefined);
        setShowNewEntry(!familyMode);
        navigateView("record");
      }
    },
    onError: err => {
      toast.error("Failed to create project: " + err.message);
    },
  });
  const createChapterMutation = trpc.chapters.create.useMutation();
  // Separate from manual book creation: creating an upload destination must not
  // change views or unmount the flow holding the selected file and retry state.
  const createPhotoProjectMutation = trpc.projects.create.useMutation();

  const projects = projectsQuery.data ?? [];
  const chapters = chaptersQuery.data ?? [];
  const prompts = promptsQuery.data ?? [];
  const customPrompts = customPromptsQuery.data ?? [];

  // Suggestions are only used when the family explicitly adds an entry.
  const allPrompts = useMemo(
    () => [
      ...prompts.map(p => ({ text: p.text, isCustom: false })),
      ...customPrompts.map(p => ({ text: p.text, isCustom: true })),
    ],
    [promptsQuery.data, customPromptsQuery.data]
  );

  // Auto-select first project if available
  useEffect(() => {
    if (projects.length > 0 && selectedProjectId === null) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const ensurePhotoProject = useCallback(async (): Promise<number> => {
    if (selectedProjectId !== null) return selectedProjectId;
    if (photoProjectIdRef.current !== null) return photoProjectIdRef.current;
    // A failed or unfinished list request is not evidence that the account has
    // no books. Never turn a query failure into a new book.
    if (projectsQuery.isError) {
      throw new Error(
        "Could not load your books. Try again before uploading a photo."
      );
    }
    if (!projectsQuery.isSuccess) {
      throw new Error(
        "Your books are still loading. Please try again in a moment."
      );
    }
    const existing = projectsQuery.data?.[0];
    if (existing) {
      setSelectedProjectId(existing.id);
      return existing.id;
    }
    if (creatingPhotoProjectRef.current) return creatingPhotoProjectRef.current;
    const creation = (async () => {
      const project = await createPhotoProjectMutation.mutateAsync({
        title: "Our Family Memories",
      });
      if (!project)
        throw new Error(
          "Your family book could not be created. Please try again."
        );
      // Remember the confirmed ID before any query refresh, so upload failures
      // and concurrent calls continue using this same book.
      photoProjectIdRef.current = project.id;
      utils.projects.list.setData(undefined, current =>
        current?.some(item => item.id === project.id)
          ? current
          : [...(current ?? []), project]
      );
      setSelectedProjectId(project.id);
      setSelectedChapterId(undefined);
      void utils.projects.list.invalidate();
      return project.id;
    })();
    creatingPhotoProjectRef.current = creation;
    try {
      return await creation;
    } finally {
      creatingPhotoProjectRef.current = null;
    }
  }, [
    selectedProjectId,
    projectsQuery.isError,
    projectsQuery.isSuccess,
    projectsQuery.data,
    createPhotoProjectMutation.mutateAsync,
    utils,
  ]);

  const handleAddEntry = async () => {
    if (
      !selectedProjectId ||
      !newEntryPrompt.trim() ||
      creatingEntryRef.current ||
      recordingBusyRef.current
    )
      return;
    creatingEntryRef.current = true;
    try {
      const existing = await utils.chapters.list.fetch({
        projectId: selectedProjectId,
      });
      const chapter = await createChapterMutation.mutateAsync({
        projectId: selectedProjectId,
        promptText: newEntryPrompt.trim(),
        slotNumber: nextChapterSlot(existing),
      });
      if (!chapter) throw new Error("The new entry could not be created.");
      utils.chapters.list.setData({ projectId: selectedProjectId }, [
        ...existing,
        chapter,
      ]);
      setSelectedChapterId(chapter.id);
      setShowNewEntry(false);
      toast.success(
        "New entry ready. Press to Start Talking when you are ready."
      );
      void utils.chapters.list.invalidate({ projectId: selectedProjectId });
    } catch (err) {
      toast.error(
        "Could not add entry: " +
          (err instanceof Error ? err.message : "Please try again.")
      );
    } finally {
      creatingEntryRef.current = false;
    }
  };

  const refreshChapters = () => {
    chaptersQuery.refetch();
  };

  const handleRecordNow = (chapterId: number) => {
    if (
      !recordingBusyRef.current &&
      chapters.some(chapter => chapter.id === chapterId)
    ) {
      setSelectedChapterId(chapterId);
      navigateView("record");
    }
  };

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  // Auth guard: redirect to login if not authenticated
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <p className="text-sm text-muted-foreground">
            Loading your dashboard...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-secondary/20">
        <div className="max-w-md text-center p-8">
          <BookHeart className="w-12 h-12 text-primary/40 mx-auto mb-4" />
          <h1 className="font-display text-2xl font-semibold text-foreground mb-2">
            Your photos and stories belong together.
          </h1>
          <p className="text-muted-foreground mb-6">
            Sign in to save your family photos privately, then speak or type the
            stories behind them. No book title or question setup needed.
          </p>
          <Button asChild size="lg" className="text-base rounded-xl">
            <Link href={PHOTO_LOGIN_PATH}>Sign in to save photos</Link>
          </Button>
        </div>
      </div>
    );
  }

  // ─── Photo-first family view ───
  if (view === "photos") {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {selectedProject
                  ? `Your book: ${selectedProject.title}`
                  : "Your private family memories"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={recordingBusy}
                onClick={() => navigateView("overview")}
              >
                <BookOpen className="w-4 h-4 mr-2" />
                All books
              </Button>
              <Button
                variant="outline"
                disabled={
                  recordingBusy ||
                  projectsQuery.isLoading ||
                  projectsQuery.isError
                }
                onClick={() => {
                  if (recordingBusyRef.current) return;
                  setFamilyMode(true);
                  if (selectedProjectId) navigateView("record");
                  else {
                    navigateView("overview");
                    setShowNewProject(true);
                  }
                }}
              >
                <Mic className="w-4 h-4 mr-2" />
                Tell a Story
              </Button>
              <Button
                variant="ghost"
                disabled={recordingBusy}
                onClick={() => {
                  if (recordingBusyRef.current) return;
                  changeMode(false);
                  navigateView(selectedProjectId ? "record" : "overview");
                }}
              >
                Advanced tools
              </Button>
              {user.role === "admin" && (
                <Button
                  variant="ghost"
                  disabled={recordingBusy}
                  onClick={() => navigateView("admin")}
                >
                  Account Audience
                </Button>
              )}
            </div>
          </div>

          <PhotoStoryFlow
            projectId={selectedProjectId ?? undefined}
            chapters={chapters}
            loading={
              projectsQuery.isLoading ||
              (projects.length > 0 && selectedProjectId === null) ||
              (selectedProjectId !== null && chaptersQuery.isLoading)
            }
            error={
              projectsQuery.isError
                ? `Could not load your books: ${projectsQuery.error.message}`
                : chaptersQuery.isError && selectedProjectId !== null
                  ? chaptersQuery.error.message
                  : undefined
            }
            ensureProject={ensurePhotoProject}
            initialChapterId={selectedChapterId}
            prompts={allPrompts}
            onChaptersUpdated={refreshChapters}
            onBusyChange={handleBusyChange}
            disabled={recoveryBusy}
            onRetry={() => {
              if (projectsQuery.isError) void projectsQuery.refetch();
              if (selectedProjectId !== null) void chaptersQuery.refetch();
            }}
          />

          {selectedProject && (
            <Button
              variant="outline"
              size="lg"
              className="min-h-12 w-fit"
              disabled={
                recordingBusy ||
                chaptersQuery.isLoading ||
                chaptersQuery.isError
              }
              onClick={() => setShowPhotoBook(true)}
            >
              <BookOpen className="w-5 h-5 mr-2" />
              Read Our Book
            </Button>
          )}
          {selectedProject && (
            <Dialog open={showPhotoBook} onOpenChange={setShowPhotoBook}>
              <DialogContent
                className="sm:max-w-5xl max-h-[90vh] overflow-y-auto"
                aria-describedby={undefined}
              >
                <DialogHeader>
                  <DialogTitle className="font-display text-2xl">
                    Read Our Book
                  </DialogTitle>
                </DialogHeader>
                <BookFlipbookPreview
                  project={selectedProject}
                  chapters={chapters}
                />
              </DialogContent>
            </Dialog>
          )}
          <RecordingRecoveryPanel
            ownerId={user.id}
            projectId={selectedProjectId ?? undefined}
            disabled={recordingBusy}
            onSaved={() => {
              void utils.chapters.list.invalidate();
            }}
            onBusyChange={handleRecoveryBusyChange}
          />
        </div>
      </DashboardLayout>
    );
  }

  if (view === "admin") {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <Button
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={() => navigateView("overview")}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          {user.role === "admin" ? (
            <AdminAccountDashboard />
          ) : (
            <Card className="max-w-xl mx-auto p-8 text-center">
              <UsersRound className="w-9 h-9 mx-auto text-primary/50" />
              <h2 className="font-display text-2xl font-semibold mt-4">
                Admin access only
              </h2>
              <p className="text-muted-foreground mt-2">
                This account audience is available only to Living Voice Album
                administrators.
              </p>
            </Card>
          )}
        </div>
      </DashboardLayout>
    );
  }

  // ─── Overview View ───
  if (view === "overview") {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-8 p-4 md:p-8">
          {/* Header */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="font-display text-3xl md:text-4xl font-semibold text-foreground">
                Welcome, {user?.name?.split(" ")[0] || "Friend"}
              </h1>
              <p className="text-muted-foreground mt-1">
                Your family legacy projects and recordings.
              </p>
            </div>
            {user.role === "admin" && (
              <Button
                variant="outline"
                size="lg"
                onClick={() => navigateView("admin")}
              >
                <UsersRound className="w-5 h-5 mr-2" />
                Account Audience
              </Button>
            )}
            <Dialog open={showNewProject} onOpenChange={setShowNewProject}>
              <DialogTrigger asChild>
                <Button size="lg" className="text-base rounded-xl">
                  <Plus className="w-5 h-5 mr-2" />
                  New Legacy Book
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="font-display text-2xl">
                    Create a New Legacy Book
                  </DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 py-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="title" className="text-sm font-semibold">
                      Book Title
                    </Label>
                    <Input
                      id="title"
                      placeholder="e.g., Grandma Rose's Stories"
                      value={newProjectTitle}
                      onChange={e => setNewProjectTitle(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label
                      htmlFor="recipient"
                      className="text-sm font-semibold"
                    >
                      Whose stories are we preserving?
                    </Label>
                    <Input
                      id="recipient"
                      placeholder="e.g., Rosemary Johnson"
                      value={newProjectRecipient}
                      onChange={e => setNewProjectRecipient(e.target.value)}
                    />
                  </div>
                  <Button
                    onClick={() => {
                      if (!newProjectTitle.trim()) {
                        toast.error("Please enter a book title.");
                        return;
                      }
                      createProjectMutation.mutate({
                        title: newProjectTitle,
                        recipientName: newProjectRecipient || undefined,
                      });
                    }}
                    disabled={createProjectMutation.isPending}
                    className="mt-2"
                  >
                    {createProjectMutation.isPending
                      ? "Creating..."
                      : "Create & Start Recording"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <Card className="rounded-3xl border-primary/20 bg-primary/5 p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <p className="text-sm font-semibold uppercase tracking-wide text-primary">
                  Your family photo stories
                </p>
                <h2 className="font-display text-2xl md:text-3xl font-semibold">
                  Upload a photo. Tell its story.
                </h2>
                <p className="text-lg text-muted-foreground">
                  Speak or type the memory behind it.
                </p>
                <p className="text-base text-muted-foreground">
                  No book title or interview question needed to get started.
                </p>
              </div>
              <div className="flex flex-col gap-3">
                <Button
                  size="lg"
                  className="min-h-14 text-lg rounded-xl whitespace-normal"
                  disabled={recordingBusy}
                  onClick={() => {
                    changeMode(true);
                    navigateView("photos");
                  }}
                >
                  <Camera className="w-5 h-5 mr-2" />
                  Upload a Photo
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="min-h-12 text-base"
                  disabled={recordingBusy}
                  onClick={() => {
                    changeMode(false);
                    if (selectedProjectId) navigateView("record");
                  }}
                >
                  Open full dashboard
                </Button>
              </div>
            </div>
          </Card>

          <RecordingRecoveryPanel
            ownerId={user.id}
            disabled={recordingBusy}
            onSaved={() => {
              void utils.chapters.list.invalidate();
            }}
            onBusyChange={handleRecoveryBusyChange}
          />

          {projects.length === 0 && (
            <FirstBookGuide onCreateBook={() => setShowNewProject(true)} />
          )}

          {/* Projects grid */}
          {projects.length === 0 ? (
            <Card className="p-12 text-center border-dashed">
              <BookHeart className="w-12 h-12 text-primary/30 mx-auto mb-4" />
              <h3 className="font-display text-2xl font-semibold text-foreground mb-2">
                No legacy books yet
              </h3>
              <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                Create your first family legacy book to start recording stories
                and uploading photos. Each book becomes a beautiful printed
                heirloom with QR codes linking to voice recordings.
              </p>
              <Button
                size="lg"
                onClick={() => setShowNewProject(true)}
                className="text-base rounded-xl"
              >
                <Plus className="w-5 h-5 mr-2" />
                Create Your First Legacy Book
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {projects.map(project => {
                const projectChapters =
                  project.id === selectedProjectId ? chapters : [];
                const completed = projectChapters.filter(
                  c => c.status === "complete"
                ).length;
                const total = projectChapters.length;
                const progress =
                  total > 0 ? Math.round((completed / total) * 100) : 0;

                return (
                  <Card
                    key={project.id}
                    className="p-6 hover:shadow-lg transition-all cursor-pointer group"
                    onClick={() => {
                      if (recordingBusyRef.current) return;
                      setSelectedProjectId(project.id);
                      setSelectedChapterId(undefined);
                      navigateView(familyMode ? "photos" : "record");
                    }}
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/8 border border-primary/12">
                        <BookOpen className="w-6 h-6 text-primary" />
                      </div>
                      <span
                        className={`text-xs font-semibold px-3 py-1 rounded-full ${
                          project.status === "completed"
                            ? "bg-primary/10 text-primary"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {project.status === "completed"
                          ? "Completed"
                          : "In Progress"}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-foreground mb-1">
                      {project.title}
                    </h3>
                    {project.recipientName && (
                      <p className="text-sm text-muted-foreground mb-4">
                        For: {project.recipientName}
                      </p>
                    )}
                    {total > 0 && (
                      <div className="mt-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs text-muted-foreground">
                            {completed} of {total} chapters
                          </span>
                          <span className="text-xs font-semibold text-foreground">
                            {progress}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-border overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="mt-4 flex items-center gap-2 text-sm text-primary font-medium group-hover:gap-3 transition-all">
                      Continue
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </DashboardLayout>
    );
  }

  // ─── Record View ───
  if (view === "record" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateView("overview")}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                All Projects
              </Button>
              <div>
                <h1 className="font-display text-2xl md:text-3xl font-semibold text-foreground">
                  {selectedProject?.title || "Recording"}
                </h1>
                {selectedProject?.recipientName && (
                  <p className="text-sm text-muted-foreground">
                    Preserving {selectedProject.recipientName}'s stories
                  </p>
                )}
              </div>
            </div>
            <Button
              size="lg"
              className="min-h-12 text-base"
              disabled={recordingBusy}
              onClick={() => navigateView("photos")}
            >
              <Camera className="w-5 h-5 mr-2" />
              Upload a Photo
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="min-h-12 text-base"
              disabled={recordingBusy}
              onClick={() => changeMode(!familyMode)}
            >
              {familyMode
                ? "More options — full dashboard"
                : "Family Recording Mode"}
            </Button>
            {!familyMode && (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    disabled={
                      recordingBusy ||
                      chaptersQuery.isLoading ||
                      chaptersQuery.isError
                    }
                    onClick={() => setShowNewEntry(true)}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add New Entry
                  </Button>
                  <Button
                    variant={view === "record" ? "default" : "outline"}
                    size="sm"
                    onClick={() => navigateView("record")}
                  >
                    <Mic className="w-4 h-4 mr-2" />
                    Record
                  </Button>
                  <Button
                    variant={
                      (view as string) === "tracker" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => navigateView("tracker")}
                  >
                    <LayoutGrid className="w-4 h-4 mr-2" />
                    Status Tracker
                  </Button>
                  <Button
                    variant={
                      (view as string) === "prompts" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => navigateView("prompts")}
                  >
                    <MessageCircle className="w-4 h-4 mr-2" />
                    Custom Prompts
                  </Button>
                  <Button
                    variant={(view as string) === "ai" ? "default" : "outline"}
                    size="sm"
                    onClick={() => navigateView("ai")}
                  >
                    <Sparkles className="w-4 h-4 mr-2" />
                    AI Generator
                  </Button>
                  <Button
                    variant={
                      (view as string) === "layout" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => navigateView("layout")}
                  >
                    <Layout className="w-4 h-4 mr-2" />
                    Book Layout
                  </Button>
                  <Button
                    variant={
                      (view as string) === "mindmap" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => navigateView("mindmap")}
                  >
                    <Brain className="w-4 h-4 mr-2" />
                    Mind Map
                  </Button>
                  <Button
                    variant={
                      (view as string) === "memory" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => navigateView("memory")}
                  >
                    <Cloud className="w-4 h-4 mr-2" />
                    Memory Lane
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("people")}
                  >
                    <Tags className="w-4 h-4 mr-2" />
                    People Tags
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("timeline")}
                  >
                    <CalendarDays className="w-4 h-4 mr-2" />
                    Timeline
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("production")}
                  >
                    <FileHeart className="w-4 h-4 mr-2" />
                    Produce Book
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("collaborate")}
                  >
                    <UsersRound className="w-4 h-4 mr-2" />
                    Collaborate
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("reliability")}
                  >
                    <ShieldCheck className="w-4 h-4 mr-2" />
                    Trust Center
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("sharing")}
                  >
                    <Share2 className="w-4 h-4 mr-2" />
                    Share
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateView("export")}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Export
                  </Button>
                </div>
              </>
            )}
          </div>

          <RecordingRecoveryPanel
            ownerId={user.id}
            projectId={selectedProjectId}
            onSaved={refreshChapters}
            disabled={recordingBusy}
            onBusyChange={handleRecoveryBusyChange}
          />
          {familyMode && selectedProject ? (
            <FamilyRecordingMode
              key={selectedProjectId}
              project={selectedProject}
              chapters={chapters}
              loading={chaptersQuery.isLoading}
              error={
                chaptersQuery.isError ? chaptersQuery.error.message : undefined
              }
              initialChapterId={selectedChapterId}
              prompts={allPrompts}
              onChaptersUpdated={refreshChapters}
              onBusyChange={handleBusyChange}
              disabled={recoveryBusy}
              onRetry={() => {
                void chaptersQuery.refetch();
              }}
            />
          ) : (
            <>
              {/* Recording Portal */}
              {chaptersQuery.isLoading ? (
                <Card className="p-12 text-center">
                  <p className="text-muted-foreground">
                    Loading your story entries...
                  </p>
                </Card>
              ) : chaptersQuery.isError ? (
                <Card className="p-12 text-center space-y-4">
                  <p role="alert" className="text-destructive">
                    Could not load entries: {chaptersQuery.error.message}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => chaptersQuery.refetch()}
                  >
                    Try Again
                  </Button>
                </Card>
              ) : chapters.length > 0 ? (
                <RecordingPortal
                  key={selectedProjectId}
                  projectId={selectedProjectId}
                  chapters={chapters}
                  initialChapterId={selectedChapterId}
                  onBusyChange={handleBusyChange}
                  disabled={recoveryBusy}
                  onChaptersUpdated={refreshChapters}
                />
              ) : (
                <Card className="p-12 text-center space-y-4">
                  <Mic className="w-10 h-10 text-primary/50 mx-auto" />
                  <h2 className="font-display text-2xl font-semibold">
                    Every family story starts with one memory.
                  </h2>
                  <p className="text-muted-foreground max-w-lg mx-auto">
                    Add a story entry, choose a question, then record audio or
                    video. Nothing records until you press the start button.
                  </p>
                  <Button size="lg" onClick={() => setShowNewEntry(true)}>
                    <Plus className="w-5 h-5 mr-2" />
                    Add Your First Story
                  </Button>
                </Card>
              )}
            </>
          )}
          <Dialog
            open={showNewEntry}
            onOpenChange={open => {
              if (!createChapterMutation.isPending && !creatingEntryRef.current)
                setShowNewEntry(open);
            }}
          >
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">
                  Add a New Story Entry
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <p className="text-sm text-muted-foreground">
                  Choose a question or write your own. This creates one entry in
                  this book, ready for a recording and photo.
                </p>
                {allPrompts.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="entry-suggestion">
                      Choose a suggested question
                    </Label>
                    <select
                      id="entry-suggestion"
                      className="w-full rounded-md border border-input bg-background text-foreground p-3 text-sm"
                      defaultValue=""
                      disabled={createChapterMutation.isPending}
                      onChange={event => {
                        if (event.target.value)
                          setNewEntryPrompt(event.target.value);
                      }}
                    >
                      <option value="">
                        Browse family interview questions...
                      </option>
                      {allPrompts.map((prompt, index) => (
                        <option key={index} value={prompt.text}>
                          {prompt.isCustom ? "Your question: " : ""}
                          {prompt.text}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="entry-question">
                    Story topic or interview question
                  </Label>
                  <Textarea
                    id="entry-question"
                    value={newEntryPrompt}
                    maxLength={2000}
                    disabled={createChapterMutation.isPending}
                    onChange={event => setNewEntryPrompt(event.target.value)}
                    className="min-h-[110px] text-base"
                  />
                </div>
                {createChapterMutation.error && (
                  <p role="alert" className="text-sm text-destructive">
                    Entry not added: {createChapterMutation.error.message}. Your
                    question is still here.
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    disabled={createChapterMutation.isPending}
                    onClick={() => setShowNewEntry(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    disabled={
                      createChapterMutation.isPending || !newEntryPrompt.trim()
                    }
                    onClick={handleAddEntry}
                  >
                    {createChapterMutation.isPending
                      ? "Adding Entry..."
                      : "Add Entry & Record"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardLayout>
    );
  }

  // ─── Tracker View ───
  if (view === "tracker" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateView("overview")}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                All Projects
              </Button>
              <div>
                <h1 className="font-display text-2xl md:text-3xl font-semibold text-foreground">
                  Media Status Tracker
                </h1>
                <p className="text-sm text-muted-foreground">
                  {selectedProject?.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant={view === "tracker" ? "default" : "outline"}
                size="sm"
                onClick={() => navigateView("tracker")}
              >
                <LayoutGrid className="w-4 h-4 mr-2" />
                Status Tracker
              </Button>
            </div>
          </div>

          {chapters.length > 0 ? (
            <MediaStatusTracker
              chapters={chapters}
              onRecordNow={handleRecordNow}
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-20">
              <p className="text-muted-foreground">No chapters to track yet.</p>
            </div>
          )}
        </div>
      </DashboardLayout>
    );
  }

  // ─── Book Layout Editor View ───
  if (view === "layout" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateView("overview")}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                All Projects
              </Button>
              <div>
                <h1 className="font-display text-2xl md:text-3xl font-semibold text-foreground">
                  Book Layout Editor
                </h1>
                <p className="text-sm text-muted-foreground">
                  {selectedProject?.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("tracker")}
              >
                <LayoutGrid className="w-4 h-4 mr-2" />
                Status Tracker
              </Button>
              <Button
                variant={view === "layout" ? "default" : "outline"}
                size="sm"
                onClick={() => navigateView("layout")}
              >
                <Layout className="w-4 h-4 mr-2" />
                Book Layout
              </Button>
            </div>
          </div>

          <BookLayoutEditor projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Mind Map View ───
  if (view === "mindmap" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateView("record")}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Record
              </Button>
              <div>
                <h1 className="font-display text-2xl md:text-3xl font-semibold text-foreground">
                  Photo Mind Map
                </h1>
                <p className="text-sm text-muted-foreground">
                  {selectedProject?.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("memory")}
              >
                <Cloud className="w-4 h-4 mr-2" />
                Memory Lane
              </Button>
            </div>
          </div>

          <PhotoMindMap projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Memory Lane View ───
  if (view === "memory" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateView("record")}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Record
              </Button>
              <div>
                <h1 className="font-display text-2xl md:text-3xl font-semibold text-foreground">
                  Memory Lane
                </h1>
                <p className="text-sm text-muted-foreground">
                  {selectedProject?.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateView("mindmap")}
              >
                <Brain className="w-4 h-4 mr-2" />
                Mind Map
              </Button>
            </div>
          </div>

          <MemoryLane
            projectId={selectedProjectId}
            onBusyChange={handleBusyChange}
          />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Project Trust Center View ───
  if (view === "reliability" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("export")}
            >
              <Download className="w-4 h-4 mr-2" />
              Export & Backup
            </Button>
          </div>
          <ProjectTrustCenter
            project={selectedProject}
            onUpdated={() => projectsQuery.refetch()}
          />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Family Collaboration View ───
  if (view === "collaborate" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("sharing")}
            >
              <Share2 className="w-4 h-4 mr-2" />
              Private Sharing
            </Button>
          </div>
          <CollaborationHub projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Book Production View ───
  if (view === "production" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("export")}
            >
              <Download className="w-4 h-4 mr-2" />
              Export & Backup
            </Button>
          </div>
          <BookProductionStudio
            project={selectedProject}
            chapters={chapters}
            onProjectUpdated={() => projectsQuery.refetch()}
            onChaptersUpdated={refreshChapters}
          />
          <BookFlipbookPreview project={selectedProject} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Timeline View ───
  if (view === "timeline" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("layout")}
            >
              <Layout className="w-4 h-4 mr-2" />
              Book Layout
            </Button>
          </div>
          <FamilyTimeline projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Export View ───
  if (view === "export" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("sharing")}
            >
              <Share2 className="w-4 h-4 mr-2" />
              Private Sharing
            </Button>
          </div>
          <ExportCenter
            project={{
              id: selectedProject.id,
              title: selectedProject.title,
              recipientName: selectedProject.recipientName || null,
            }}
            chapters={chapters}
          />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Private Sharing View ───
  if (view === "sharing" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("export")}
            >
              <Download className="w-4 h-4 mr-2" />
              Export & Backup
            </Button>
          </div>
          <ShareCenter
            projectId={selectedProjectId}
            projectTitle={selectedProject.title}
            chapters={chapters}
          />
        </div>
      </DashboardLayout>
    );
  }

  // ─── People Tags View ───
  if (view === "people" && selectedProjectId) {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("record")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Record
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateView("sharing")}
            >
              <Share2 className="w-4 h-4 mr-2" />
              Private Sharing
            </Button>
          </div>
          <TagManager projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Custom Prompts View ───
  if (view === "prompts") {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("overview")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              All Projects
            </Button>
          </div>

          <CustomPromptManager />
        </div>
      </DashboardLayout>
    );
  }

  // ─── AI Prompt Generator View ───
  if (view === "ai") {
    return (
      <DashboardLayout navigationBlocked={recordingBusy}>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateView("overview")}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              All Projects
            </Button>
          </div>

          <AIPromptGenerator />
        </div>
      </DashboardLayout>
    );
  }

  // Fallback
  return (
    <DashboardLayout navigationBlocked={recordingBusy}>
      <div className="p-8">
        <Button onClick={() => navigateView("overview")}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Overview
        </Button>
      </div>
    </DashboardLayout>
  );
}
