import { useEffect, useState, useCallback } from "react";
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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
} from "lucide-react";
import { toast } from "sonner";
import { startLogin } from "@/const";

type View = "overview" | "record" | "tracker" | "prompts" | "ai" | "layout" | "mindmap" | "memory" | "timeline" | "production" | "collaborate" | "reliability" | "export" | "sharing" | "people" | "admin";

export default function Dashboard() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>("overview");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [newProjectRecipient, setNewProjectRecipient] = useState("");

  const projectsQuery = trpc.projects.list.useQuery();
  const chaptersQuery = trpc.chapters.list.useQuery(
    { projectId: selectedProjectId! },
    { enabled: selectedProjectId !== null },
  );
  const promptsQuery = trpc.prompts.list.useQuery();
  const customPromptsQuery = trpc.customPrompts.list.useQuery();
  const createProjectMutation = trpc.projects.create.useMutation({
    onSuccess: (project) => {
      toast.success("Project created! Let's start recording.");
      setShowNewProject(false);
      setNewProjectTitle("");
      setNewProjectRecipient("");
      projectsQuery.refetch();
      if (project) {
        setSelectedProjectId(project.id);
        setView("record");
      }
    },
    onError: (err) => {
      toast.error("Failed to create project: " + err.message);
    },
  });
  const createChapterMutation = trpc.chapters.create.useMutation();

  const projects = projectsQuery.data ?? [];
  const chapters = chaptersQuery.data ?? [];
  const prompts = promptsQuery.data ?? [];
  const customPrompts = customPromptsQuery.data ?? [];

  // Merge default and custom prompts for chapter creation
  const allPrompts = [
    ...prompts.map(p => ({ text: p.text, isCustom: false })),
    ...customPrompts.map(p => ({ text: p.text, isCustom: true })),
  ];

  // Auto-select first project if available
  useEffect(() => {
    if (projects.length > 0 && selectedProjectId === null) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  // Auto-create chapters when entering a new project with no chapters
  const ensureChapters = useCallback(async () => {
    if (!selectedProjectId || chapters.length > 0 || allPrompts.length === 0) return;
    // Create chapters from merged default + custom prompts (up to 12)
    const maxChapters = Math.min(12, allPrompts.length);
    for (let i = 0; i < maxChapters; i++) {
      await createChapterMutation.mutateAsync({
        projectId: selectedProjectId,
        promptText: allPrompts[i].text,
        slotNumber: i + 1,
      });
    }
    chaptersQuery.refetch();
  }, [selectedProjectId, chapters.length, allPrompts, createChapterMutation, chaptersQuery]);

  useEffect(() => {
    ensureChapters();
  }, [ensureChapters]);

  const refreshChapters = () => {
    chaptersQuery.refetch();
  };

  const handleRecordNow = (chapterId: number) => {
    // Find the chapter index and navigate to record view
    const idx = chapters.findIndex(c => c.id === chapterId);
    if (idx >= 0) {
      // We need to set the current index in RecordingPortal
      // For now, just switch to record view
      setView("record");
    }
  };

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  // Auth guard: redirect to login if not authenticated
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <p className="text-sm text-muted-foreground">Loading your dashboard...</p>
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
            Please Sign In
          </h1>
          <p className="text-muted-foreground mb-6">
            You need to be signed in to access your family legacy dashboard and recording portal.
          </p>
          <Button size="lg" onClick={() => startLogin()} className="text-base rounded-xl">
            Sign In to Continue
          </Button>
        </div>
      </div>
    );
  }

  if (view === "admin") {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <Button variant="ghost" size="sm" className="w-fit" onClick={() => setView("overview")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Dashboard</Button>
          {user.role === "admin" ? <AdminAccountDashboard /> : <Card className="max-w-xl mx-auto p-8 text-center"><UsersRound className="w-9 h-9 mx-auto text-primary/50" /><h2 className="font-display text-2xl font-semibold mt-4">Admin access only</h2><p className="text-muted-foreground mt-2">This account audience is available only to Living Voice Album administrators.</p></Card>}
        </div>
      </DashboardLayout>
    );
  }

  // ─── Overview View ───
  if (view === "overview") {
    return (
      <DashboardLayout>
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
            {user.role === "admin" && <Button variant="outline" size="lg" onClick={() => setView("admin")}><UsersRound className="w-5 h-5 mr-2" />Account Audience</Button>}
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
                    <Label htmlFor="recipient" className="text-sm font-semibold">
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

          {projects.length === 0 && <FirstBookGuide onCreateBook={() => setShowNewProject(true)} />}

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
              <Button size="lg" onClick={() => setShowNewProject(true)} className="text-base rounded-xl"><Plus className="w-5 h-5 mr-2" />Create Your First Legacy Book</Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {projects.map(project => {
                const projectChapters = project.id === selectedProjectId ? chapters : [];
                const completed = projectChapters.filter(c => c.status === "complete").length;
                const total = projectChapters.length;
                const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

                return (
                  <Card
                    key={project.id}
                    className="p-6 hover:shadow-lg transition-all cursor-pointer group"
                    onClick={() => {
                      setSelectedProjectId(project.id);
                      setView("record");
                    }}
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/8 border border-primary/12">
                        <BookOpen className="w-6 h-6 text-primary" />
                      </div>
                      <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                        project.status === "completed"
                          ? "bg-primary/10 text-primary"
                          : "bg-secondary text-muted-foreground"
                      }`}>
                        {project.status === "completed" ? "Completed" : "In Progress"}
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
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setView("overview")}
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
            <div className="flex items-center gap-2">
              <Button
                variant={view === "record" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant={(view as string) === "tracker" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("tracker")}
              >
                <LayoutGrid className="w-4 h-4 mr-2" />
                Status Tracker
              </Button>
              <Button
                variant={(view as string) === "prompts" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("prompts")}
              >
                <MessageCircle className="w-4 h-4 mr-2" />
                Custom Prompts
              </Button>
              <Button
                variant={(view as string) === "ai" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("ai")}
              >
                <Sparkles className="w-4 h-4 mr-2" />
                AI Generator
              </Button>
              <Button
                variant={(view as string) === "layout" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("layout")}
              >
                <Layout className="w-4 h-4 mr-2" />
                Book Layout
              </Button>
              <Button
                variant={(view as string) === "mindmap" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("mindmap")}
              >
                <Brain className="w-4 h-4 mr-2" />
                Mind Map
              </Button>
              <Button
                variant={(view as string) === "memory" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("memory")}
              >
                <Cloud className="w-4 h-4 mr-2" />
                Memory Lane
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("people")}>
                <Tags className="w-4 h-4 mr-2" />
                People Tags
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("timeline")}>
                <CalendarDays className="w-4 h-4 mr-2" />
                Timeline
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("production")}>
                <FileHeart className="w-4 h-4 mr-2" />
                Produce Book
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("collaborate")}>
                <UsersRound className="w-4 h-4 mr-2" />
                Collaborate
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("reliability")}>
                <ShieldCheck className="w-4 h-4 mr-2" />
                Trust Center
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("sharing")}>
                <Share2 className="w-4 h-4 mr-2" />
                Share
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("export")}>
                <Download className="w-4 h-4 mr-2" />
                Export
              </Button>
            </div>
          </div>

          {/* Recording Portal */}
          {chapters.length > 0 ? (
            <RecordingPortal
              projectId={selectedProjectId}
              chapters={chapters}
              onChaptersUpdated={refreshChapters}
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-20">
              <p className="text-muted-foreground">
                {prompts.length === 0
                  ? "Loading prompts..."
                  : "Setting up your chapters..."}
              </p>
            </div>
          )}
        </div>
      </DashboardLayout>
    );
  }

  // ─── Tracker View ───
  if (view === "tracker" && selectedProjectId) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setView("overview")}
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
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant={view === "tracker" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("tracker")}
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
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setView("overview")}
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
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setView("record")}
              >
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setView("tracker")}
              >
                <LayoutGrid className="w-4 h-4 mr-2" />
                Status Tracker
              </Button>
              <Button
                variant={view === "layout" ? "default" : "outline"}
                size="sm"
                onClick={() => setView("layout")}
              >
                <Layout className="w-4 h-4 mr-2" />
                Book Layout
              </Button>
            </div>
          </div>

          <BookLayoutEditor
            projectId={selectedProjectId}
            chapters={chapters}
          />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Mind Map View ───
  if (view === "mindmap" && selectedProjectId) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setView("record")}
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
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setView("record")}>
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("memory")}>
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
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setView("record")}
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
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setView("record")}>
                <Mic className="w-4 h-4 mr-2" />
                Record
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("mindmap")}>
                <Brain className="w-4 h-4 mr-2" />
                Mind Map
              </Button>
            </div>
          </div>

          <MemoryLane projectId={selectedProjectId} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Project Trust Center View ───
  if (view === "reliability" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap"><Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button><Button variant="outline" size="sm" onClick={() => setView("export")}><Download className="w-4 h-4 mr-2" />Export & Backup</Button></div>
          <ProjectTrustCenter project={selectedProject} onUpdated={() => projectsQuery.refetch()} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Family Collaboration View ───
  if (view === "collaborate" && selectedProjectId) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap"><Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button><Button variant="outline" size="sm" onClick={() => setView("sharing")}><Share2 className="w-4 h-4 mr-2" />Private Sharing</Button></div>
          <CollaborationHub projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Book Production View ───
  if (view === "production" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap"><Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button><Button variant="outline" size="sm" onClick={() => setView("export")}><Download className="w-4 h-4 mr-2" />Export & Backup</Button></div>
          <BookProductionStudio project={selectedProject} chapters={chapters} onProjectUpdated={() => projectsQuery.refetch()} onChaptersUpdated={refreshChapters} />
          <BookFlipbookPreview project={selectedProject} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Timeline View ───
  if (view === "timeline" && selectedProjectId) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap"><Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button><Button variant="outline" size="sm" onClick={() => setView("layout")}><Layout className="w-4 h-4 mr-2" />Book Layout</Button></div>
          <FamilyTimeline projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Export View ───
  if (view === "export" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button>
            <Button variant="outline" size="sm" onClick={() => setView("sharing")}><Share2 className="w-4 h-4 mr-2" />Private Sharing</Button>
          </div>
          <ExportCenter project={{ id: selectedProject.id, title: selectedProject.title, recipientName: selectedProject.recipientName || null }} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Private Sharing View ───
  if (view === "sharing" && selectedProjectId && selectedProject) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button>
            <Button variant="outline" size="sm" onClick={() => setView("export")}><Download className="w-4 h-4 mr-2" />Export & Backup</Button>
          </div>
          <ShareCenter projectId={selectedProjectId} projectTitle={selectedProject.title} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── People Tags View ───
  if (view === "people" && selectedProjectId) {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button variant="ghost" size="sm" onClick={() => setView("record")}><ArrowLeft className="w-4 h-4 mr-2" />Back to Record</Button>
            <Button variant="outline" size="sm" onClick={() => setView("sharing")}><Share2 className="w-4 h-4 mr-2" />Private Sharing</Button>
          </div>
          <TagManager projectId={selectedProjectId} chapters={chapters} />
        </div>
      </DashboardLayout>
    );
  }

  // ─── Custom Prompts View ───
  if (view === "prompts") {
    return (
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setView("overview")}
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
      <DashboardLayout>
        <div className="flex flex-col gap-6 p-4 md:p-8">
          {/* Top bar */}
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setView("overview")}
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
    <DashboardLayout>
      <div className="p-8">
        <Button onClick={() => setView("overview")}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Overview
        </Button>
      </div>
    </DashboardLayout>
  );
}
