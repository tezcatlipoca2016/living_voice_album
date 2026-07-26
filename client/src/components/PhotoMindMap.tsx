import { useState, useRef, useCallback, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Brain,
  Camera,
  Mic,
  Trash2,
  Plus,
  Sparkles,
  Loader2,
  MapPin,
  Video,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

interface Chapter {
  id: number;
  slotNumber: number;
  promptText: string;
  photoUrl: string | null;
  status: string;
}

interface MindMapNode {
  id: number;
  projectId: number;
  label: string;
  description: string | null;
  category: string | null;
  sourceType: "photo" | "memory" | "manual";
  sourceChapterId: number | null;
  miniShortRequested: boolean;
  xPercent: number;
  yPercent: number;
  createdAt: Date;
}

interface PhotoMindMapProps {
  projectId: number;
  chapters: Chapter[];
}

export function PhotoMindMap({ projectId, chapters }: PhotoMindMapProps) {
  const [selectedNode, setSelectedNode] = useState<MindMapNode | null>(null);
  const [draggingNode, setDraggingNode] = useState<number | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragOffset = useRef({ x: 0, y: 0 });

  const nodesQuery = trpc.mindMap.list.useQuery({ projectId });
  const generateFromPhotoMutation = trpc.mindMap.generateFromPhoto.useMutation({
    onSuccess: (data) => {
      toast.success(`Generated ${data.nodes.length} memory subjects from photo!`);
      nodesQuery.refetch();
    },
    onError: (err) => toast.error("Failed to analyze photo: " + err.message),
  });
  const updateNodeMutation = trpc.mindMap.updateNode.useMutation({
    onSuccess: () => nodesQuery.refetch(),
  });
  const deleteNodeMutation = trpc.mindMap.deleteNode.useMutation({
    onSuccess: () => {
      toast.success("Node removed");
      nodesQuery.refetch();
    },
  });

  const nodes = nodesQuery.data ?? [];
  const chaptersWithPhotos = chapters.filter(c => c.photoUrl);

  // Group nodes by category for the sidebar
  const categories = nodes.reduce((acc, node) => {
    const cat = node.category || "Uncategorized";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(node);
    return acc;
  }, {} as Record<string, MindMapNode[]>);

  // Drag handling
  const handleMouseDown = useCallback((e: React.MouseEvent, node: MindMapNode) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingNode(node.id);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nodeX = (node.xPercent / 100) * rect.width;
    const nodeY = (node.yPercent / 100) * rect.height;
    dragOffset.current = {
      x: e.clientX - rect.left - nodeX,
      y: e.clientY - rect.top - nodeY,
    };
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (draggingNode === null) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left - dragOffset.current.x) / rect.width) * 100;
    const y = ((e.clientY - rect.top - dragOffset.current.y) / rect.height) * 100;
    const clampedX = Math.max(5, Math.min(95, Math.round(x)));
    const clampedY = Math.max(5, Math.min(95, Math.round(y)));
    updateNodeMutation.mutate({
      id: draggingNode,
      xPercent: clampedX,
      yPercent: clampedY,
    });
  }, [draggingNode, updateNodeMutation]);

  const handleMouseUp = useCallback(() => {
    setDraggingNode(null);
  }, []);

  useEffect(() => {
    if (draggingNode !== null) {
      window.addEventListener("mouseup", handleMouseUp);
      return () => window.removeEventListener("mouseup", handleMouseUp);
    }
  }, [draggingNode, handleMouseUp]);

  const handleGenerateFromPhoto = (chapter: Chapter) => {
    if (!chapter.photoUrl) return;
    generateFromPhotoMutation.mutate({
      projectId,
      chapterId: chapter.id,
      photoUrl: chapter.photoUrl,
    });
  };

  const handleRequestMiniShort = (node: MindMapNode) => {
    updateNodeMutation.mutate({
      id: node.id,
      miniShortRequested: !node.miniShortRequested,
    });
    if (!node.miniShortRequested) {
      toast.success(`Mini-short recording requested for "${node.label}"`);
    }
  };

  // Category colors
  const categoryColors: Record<string, string> = {
    "Childhood": "bg-amber-100 text-amber-800 border-amber-300",
    "Sports": "bg-blue-100 text-blue-800 border-blue-300",
    "Family": "bg-rose-100 text-rose-800 border-rose-300",
    "Travel": "bg-emerald-100 text-emerald-800 border-emerald-300",
    "Career": "bg-purple-100 text-purple-800 border-purple-300",
    "School": "bg-indigo-100 text-indigo-800 border-indigo-300",
  };
  const getColor = (cat: string | null) => categoryColors[cat || ""] || "bg-gray-100 text-gray-800 border-gray-300";

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-foreground flex items-center gap-2">
            <Brain className="w-6 h-6 text-primary" />
            Photo Mind Map
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            AI analyzes your photos to discover subjects and memories, creating a visual map for story prompts.
          </p>
        </div>
      </div>

      {/* Photo source selector */}
      {chaptersWithPhotos.length > 0 && (
        <Card className="p-4 border-primary/20">
          <div className="flex items-center gap-2 mb-3">
            <Camera className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-foreground">Generate Mind Map from a Photo</h3>
          </div>
          <div className="flex flex-wrap gap-3">
            {chaptersWithPhotos.map(ch => (
              <Dialog key={ch.id}>
                <DialogTrigger asChild>
                  <button
                    onClick={() => handleGenerateFromPhoto(ch)}
                    disabled={generateFromPhotoMutation.isPending}
                    className="group relative w-24 h-24 rounded-xl overflow-hidden border-2 border-border hover:border-primary transition-all disabled:opacity-50"
                  >
                    <img
                      src={ch.photoUrl!}
                      alt={ch.promptText}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all flex items-center justify-center">
                      <Sparkles className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </button>
                </DialogTrigger>
              </Dialog>
            ))}
          </div>
          {generateFromPhotoMutation.isPending && (
            <div className="flex items-center gap-2 mt-3 text-sm text-primary">
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing photo with AI...
            </div>
          )}
        </Card>
      )}

      {/* Mind Map Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Canvas */}
        <div className="lg:col-span-2">
          <Card className="p-0 overflow-hidden">
            <div
              ref={canvasRef}
              className="relative w-full h-[500px] bg-gradient-to-br from-secondary/30 to-secondary/10 overflow-hidden"
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              style={{
                backgroundImage: `radial-gradient(circle at 50% 50%, var(--color-primary) 1px, transparent 1px)`,
                backgroundSize: "30px 30px",
              }}
            >
              {/* Center node */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                <div className="w-20 h-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-display font-semibold text-sm shadow-lg">
                  Memories
                </div>
              </div>

              {/* Connection lines (SVG overlay) */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }}>
                {nodes.map(node => (
                  <line
                    key={`line-${node.id}`}
                    x1="50%"
                    y1="50%"
                    x2={`${node.xPercent}%`}
                    y2={`${node.yPercent}%`}
                    stroke="var(--color-primary)"
                    strokeWidth="1.5"
                    strokeOpacity="0.2"
                    strokeDasharray="4 4"
                  />
                ))}
              </svg>

              {/* Mind map nodes */}
              {nodes.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center max-w-xs">
                    <Brain className="w-12 h-12 text-primary/30 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">
                      Upload photos to your chapters, then click a photo above to generate a mind map of memories and subjects.
                    </p>
                  </div>
                </div>
              ) : (
                nodes.map(node => (
                  <div
                    key={node.id}
                    className={`absolute z-20 cursor-move transition-transform ${draggingNode === node.id ? "scale-105" : "hover:scale-105"}`}
                    style={{
                      left: `${node.xPercent}%`,
                      top: `${node.yPercent}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                    onMouseDown={(e) => handleMouseDown(e, node)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNode(node);
                    }}
                  >
                    <div className={`px-3 py-2 rounded-xl border-2 shadow-sm ${getColor(node.category)} ${node.miniShortRequested ? "ring-2 ring-primary" : ""}`}>
                      <div className="text-xs font-semibold whitespace-nowrap max-w-[140px] truncate">
                        {node.label}
                      </div>
                      {node.miniShortRequested && (
                        <div className="flex items-center gap-1 mt-1 text-[10px]">
                          <Video className="w-3 h-3" />
                          <span>Short requested</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Drag nodes to rearrange. Click a node for details.
          </p>
        </div>

        {/* Sidebar: categories and node list */}
        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="font-semibold text-sm text-foreground mb-3 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-primary" />
              Subjects by Category
            </h3>
            {Object.keys(categories).length === 0 ? (
              <p className="text-xs text-muted-foreground">No subjects yet. Generate from a photo above.</p>
            ) : (
              <div className="space-y-3">
                {Object.entries(categories).map(([cat, catNodes]) => (
                  <div key={cat}>
                    <Badge variant="outline" className={`mb-2 ${getColor(cat)}`}>
                      {cat} ({catNodes.length})
                    </Badge>
                    <div className="space-y-1.5">
                      {catNodes.map(node => (
                        <div
                          key={node.id}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-secondary/50 cursor-pointer group"
                          onClick={() => setSelectedNode(node)}
                        >
                          <span className="text-xs font-medium truncate">{node.label}</span>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRequestMiniShort(node);
                              }}
                              className={`p-1 rounded ${node.miniShortRequested ? "text-primary" : "text-muted-foreground hover:text-primary"}`}
                              title={node.miniShortRequested ? "Cancel mini-short" : "Request mini-short recording"}
                            >
                              <Video className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteNodeMutation.mutate({ id: node.id });
                              }}
                              className="p-1 rounded text-muted-foreground hover:text-destructive"
                              title="Delete node"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {chaptersWithPhotos.length === 0 && (
            <Card className="p-4 border-dashed">
              <div className="text-center">
                <Camera className="w-8 h-8 text-primary/30 mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">
                  Upload photos to your chapters first, then generate a mind map from them.
                </p>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Node detail dialog */}
      <Dialog open={!!selectedNode} onOpenChange={(open) => !open && setSelectedNode(null)}>
        <DialogContent className="sm:max-w-md">
          {selectedNode && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-xl flex items-center gap-2">
                  <Brain className="w-5 h-5 text-primary" />
                  {selectedNode.label}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                {selectedNode.category && (
                  <Badge variant="outline" className={getColor(selectedNode.category)}>
                    {selectedNode.category}
                  </Badge>
                )}
                {selectedNode.description && (
                  <p className="text-sm text-muted-foreground">{selectedNode.description}</p>
                )}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Source: {selectedNode.sourceType}</span>
                  <span>•</span>
                  <span>Created {new Date(selectedNode.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    variant={selectedNode.miniShortRequested ? "default" : "outline"}
                    onClick={() => handleRequestMiniShort(selectedNode)}
                    className="flex-1"
                  >
                    <Video className="w-4 h-4 mr-2" />
                    {selectedNode.miniShortRequested ? "Mini-Short Requested" : "Request Mini-Short"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      deleteNodeMutation.mutate({ id: selectedNode.id });
                      setSelectedNode(null);
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                {selectedNode.miniShortRequested && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
                    <Zap className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <p className="text-xs text-muted-foreground">
                      A mini-short recording has been requested for this subject. The interviewer will ask about "{selectedNode.label}" during the next recording session.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
