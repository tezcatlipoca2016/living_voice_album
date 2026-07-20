import { useState, useRef, useCallback, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Image as ImageIcon,
  Type,
  QrCode,
  Trash2,
  Plus,
  Loader2,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Save,
} from "lucide-react";
import { toast } from "sonner";

interface BookPage {
  id: number;
  projectId: number;
  chapterId: number | null;
  pageNumber: number;
  template: string;
}

interface PageElement {
  id: number;
  pageId: number;
  type: "image" | "text" | "qr_code";
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  content: string | null;
  imageUrl: string | null;
  zIndex: number;
}

interface BookLayoutEditorProps {
  projectId: number;
  chapters: Array<{
    id: number;
    promptText: string;
    photoUrl: string | null;
    qrCodeUrl: string | null;
    transcript: string | null;
  }>;
}

export function BookLayoutEditor({ projectId, chapters }: BookLayoutEditorProps) {
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const pageCanvasRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{
    startX: number;
    startY: number;
    elemStartX: number;
    elemStartY: number;
    elemStartW: number;
    elemStartH: number;
    mode: "drag" | "resize";
  } | null>(null);

  // Queries
  const pagesQuery = trpc.bookPages.list.useQuery(
    { projectId },
    { enabled: !!projectId }
  );

  const elementsQuery = trpc.pageElements.list.useQuery(
    { pageId: selectedPageId! },
    { enabled: !!selectedPageId }
  );

  // Mutations
  const createPageMutation = trpc.bookPages.create.useMutation({
    onSuccess: () => {
      pagesQuery.refetch();
      toast.success("New page added!");
    },
  });

  const createElementMutation = trpc.pageElements.create.useMutation({
    onSuccess: () => {
      elementsQuery.refetch();
      toast.success("Element added! Drag to position it.");
    },
  });

  const updateElementMutation = trpc.pageElements.update.useMutation({
    onSuccess: () => {
      elementsQuery.refetch();
    },
  });

  const deleteElementMutation = trpc.pageElements.delete.useMutation({
    onSuccess: () => {
      elementsQuery.refetch();
      setSelectedElementId(null);
      toast.success("Element removed");
    },
  });

  const deletePageMutation = trpc.bookPages.delete.useMutation({
    onSuccess: () => {
      pagesQuery.refetch();
      setSelectedPageId(null);
      toast.success("Page deleted");
    },
  });

  const pages = pagesQuery.data ?? [];
  const elements = elementsQuery.data ?? [];

  // Auto-select first page or create initial pages
  useEffect(() => {
    if (pages.length > 0 && !selectedPageId) {
      setSelectedPageId(pages[0].id);
    }
  }, [pages, selectedPageId]);

  const handleCreatePage = () => {
    const nextPageNum = pages.length > 0 ? Math.max(...pages.map(p => p.pageNumber)) + 1 : 1;
    createPageMutation.mutate({ projectId, pageNumber: nextPageNum });
  };

  const handleAddElement = (type: "image" | "text" | "qr_code") => {
    if (!selectedPageId) {
      toast.error("Select a page first");
      return;
    }

    // For image elements, use the first available chapter photo
    let imageUrl: string | undefined;
    let content: string | undefined;

    if (type === "image") {
      const chapterWithPhoto = chapters.find(c => c.photoUrl);
      if (chapterWithPhoto) {
        imageUrl = chapterWithPhoto.photoUrl ?? undefined;
      }
    } else if (type === "text") {
      const chapterWithTranscript = chapters.find(c => c.transcript);
      content = chapterWithTranscript?.transcript || "Your story will appear here...";
    } else if (type === "qr_code") {
      const chapterWithQr = chapters.find(c => c.qrCodeUrl);
      imageUrl = chapterWithQr?.qrCodeUrl ?? undefined;
    }

    createElementMutation.mutate({
      pageId: selectedPageId,
      type,
      xPercent: 15,
      yPercent: 15,
      widthPercent: type === "text" ? 60 : 40,
      heightPercent: type === "text" ? 30 : 40,
      content,
      imageUrl,
    });
  };

  // Drag and resize logic
  const handleMouseDown = useCallback(
    (e: React.MouseEvent, element: PageElement, mode: "drag" | "resize") => {
      e.preventDefault();
      e.stopPropagation();
      setSelectedElementId(element.id);

      const canvas = pageCanvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      dragState.current = {
        startX: e.clientX,
        startY: e.clientY,
        elemStartX: element.xPercent,
        elemStartY: element.yPercent,
        elemStartW: element.widthPercent,
        elemStartH: element.heightPercent,
        mode,
      };

      if (mode === "drag") setIsDragging(true);
      else setIsResizing(true);

      const handleMouseMove = (moveEvent: MouseEvent) => {
        if (!dragState.current) return;
        const dx = ((moveEvent.clientX - dragState.current.startX) / rect.width) * 100;
        const dy = ((moveEvent.clientY - dragState.current.startY) / rect.height) * 100;

        if (dragState.current.mode === "drag") {
          const newX = Math.max(0, Math.min(100 - dragState.current.elemStartW, dragState.current.elemStartX + dx));
          const newY = Math.max(0, Math.min(100 - dragState.current.elemStartH, dragState.current.elemStartY + dy));
          updateElementMutation.mutate({
            id: element.id,
            xPercent: Math.round(newX),
            yPercent: Math.round(newY),
          });
        } else {
          const newW = Math.max(5, Math.min(100 - element.xPercent, dragState.current.elemStartW + dx));
          const newH = Math.max(5, Math.min(100 - element.yPercent, dragState.current.elemStartH + dy));
          updateElementMutation.mutate({
            id: element.id,
            widthPercent: Math.round(newW),
            heightPercent: Math.round(newH),
          });
        }
      };

      const handleMouseUp = () => {
        dragState.current = null;
        setIsDragging(false);
        setIsResizing(false);
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    [updateElementMutation]
  );

  const currentPage = pages.find(p => p.id === selectedPageId);
  const currentPageIdx = pages.findIndex(p => p.id === selectedPageId);

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 p-4 rounded-2xl border-2 border-border bg-card">
        <h3 className="text-lg font-semibold text-foreground flex items-center gap-2 mr-4">
          <BookOpen className="w-5 h-5 text-primary" />
          Book Layout Editor
        </h3>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddElement("image")}
            disabled={!selectedPageId || createElementMutation.isPending}
          >
            <ImageIcon className="w-4 h-4 mr-1.5" />
            Add Image
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddElement("text")}
            disabled={!selectedPageId || createElementMutation.isPending}
          >
            <Type className="w-4 h-4 mr-1.5" />
            Add Text
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAddElement("qr_code")}
            disabled={!selectedPageId || createElementMutation.isPending}
          >
            <QrCode className="w-4 h-4 mr-1.5" />
            Add QR Code
          </Button>
        </div>

        <div className="flex-1" />

        <Button
          variant="outline"
          size="sm"
          onClick={handleCreatePage}
          disabled={createPageMutation.isPending}
        >
          {createPageMutation.isPending ? (
            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
          ) : (
            <Plus className="w-4 h-4 mr-1.5" />
          )}
          New Page
        </Button>

        {selectedElementId && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => deleteElementMutation.mutate({ id: selectedElementId })}
            disabled={deleteElementMutation.isPending}
          >
            <Trash2 className="w-4 h-4 mr-1.5" />
            Delete Element
          </Button>
        )}
      </div>

      {/* Page navigation */}
      {pages.length > 0 && (
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={() => {
              if (currentPageIdx > 0) setSelectedPageId(pages[currentPageIdx - 1].id);
            }}
            disabled={currentPageIdx <= 0}
            className="p-2 rounded-lg border border-border hover:border-primary disabled:opacity-30 transition-all"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-medium text-foreground">
            Page {currentPage?.pageNumber ?? 1} of {pages.length}
          </span>
          <button
            onClick={() => {
              if (currentPageIdx < pages.length - 1) setSelectedPageId(pages[currentPageIdx + 1].id);
            }}
            disabled={currentPageIdx >= pages.length - 1}
            className="p-2 rounded-lg border border-border hover:border-primary disabled:opacity-30 transition-all"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Page canvas */}
      {selectedPageId ? (
        <div className="flex flex-col items-center">
          <div
            ref={pageCanvasRef}
            className="relative w-full max-w-2xl bg-white border-2 border-border rounded-lg shadow-lg overflow-hidden"
            style={{ aspectRatio: "3/2", minHeight: "400px" }}
            onClick={() => setSelectedElementId(null)}
          >
            {elements.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                <BookOpen className="w-12 h-12 mb-3 opacity-30" />
                <p className="text-sm">Add images, text, or QR codes to design this page</p>
                <p className="text-xs mt-1">Drag to move · Click corner to resize</p>
              </div>
            )}

            {elements.map((el) => (
              <div
                key={el.id}
                className={`absolute cursor-move select-none transition-shadow ${
                  selectedElementId === el.id
                    ? "ring-2 ring-primary ring-offset-1 shadow-lg"
                    : "hover:ring-1 hover:ring-primary/40"
                }`}
                style={{
                  left: `${el.xPercent}%`,
                  top: `${el.yPercent}%`,
                  width: `${el.widthPercent}%`,
                  height: `${el.heightPercent}%`,
                  zIndex: el.zIndex,
                }}
                onMouseDown={(e) => handleMouseDown(e, el, "drag")}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElementId(el.id);
                }}
              >
                {el.type === "image" && el.imageUrl && (
                  <img
                    src={el.imageUrl}
                    alt="Book element"
                    className="w-full h-full object-cover rounded pointer-events-none"
                    draggable={false}
                  />
                )}
                {el.type === "image" && !el.imageUrl && (
                  <div className="w-full h-full flex items-center justify-center bg-secondary/20 rounded">
                    <ImageIcon className="w-8 h-8 text-muted-foreground/40" />
                  </div>
                )}
                {el.type === "qr_code" && el.imageUrl && (
                  <div className="w-full h-full flex items-center justify-center bg-white rounded p-1">
                    <img
                      src={el.imageUrl}
                      alt="QR code"
                      className="max-w-full max-h-full object-contain pointer-events-none"
                      draggable={false}
                    />
                  </div>
                )}
                {el.type === "text" && (
                  <div className="w-full h-full overflow-hidden p-2 text-foreground/80 text-xs leading-relaxed font-serif">
                    {el.content || "Text element"}
                  </div>
                )}

                {/* Resize handle (bottom-right corner) */}
                {selectedElementId === el.id && (
                  <div
                    className="absolute -bottom-1 -right-1 w-4 h-4 bg-primary rounded-full cursor-se-resize shadow-md border-2 border-white"
                    onMouseDown={(e) => handleMouseDown(e, el, "resize")}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Page actions */}
          <div className="flex items-center gap-3 mt-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (selectedPageId) deletePageMutation.mutate({ id: selectedPageId });
              }}
              disabled={deletePageMutation.isPending}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="w-4 h-4 mr-1.5" />
              Delete This Page
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <BookOpen className="w-12 h-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium text-foreground">No pages yet</p>
          <p className="text-muted-foreground mt-2 mb-4">
            Create your first book page to start designing the layout.
          </p>
          <Button onClick={handleCreatePage} disabled={createPageMutation.isPending}>
            {createPageMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Plus className="w-4 h-4 mr-2" />
            )}
            Create First Page
          </Button>
        </div>
      )}

      {/* Help text */}
      <div className="max-w-2xl mx-auto text-center text-xs text-muted-foreground">
        <p>
          <span className="font-semibold">Tip:</span> Click an element to select it, then drag to reposition.
          Use the blue handle in the bottom-right corner to resize. Images auto-fill their container.
        </p>
      </div>
    </div>
  );
}
