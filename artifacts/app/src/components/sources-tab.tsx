import { useState, useRef } from "react";
import {
  useListSources,
  useCreateSource,
  useDeleteSource,
  getListSourcesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  FileText,
  Link as LinkIcon,
  StickyNote,
  Plus,
  Trash2,
  Loader2,
  File,
  Upload,
  FileSpreadsheet,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type SourceMode = "text" | "url" | "note" | "file";

export default function SourcesTab({ notebookId }: { notebookId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: sources, isLoading } = useListSources(notebookId, {
    query: { enabled: !!notebookId, queryKey: getListSourcesQueryKey(notebookId) },
  });

  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<SourceMode>("text");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const createSource = useCreateSource();
  const deleteSource = useDeleteSource();

  const resetForm = () => {
    setTitle("");
    setContent("");
    setFile(null);
    setMode("text");
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "file") {
      if (!file) return;
      setUploading(true);
      try {
        const fd = new FormData();
        fd.append("file", file);
        if (title.trim()) fd.append("title", title.trim());
        const r = await fetch(`${BASE}/api/notebooks/${notebookId}/sources/upload`, {
          method: "POST",
          credentials: "include",
          body: fd,
        });
        if (!r.ok) {
          const err = await r.json();
          toast({ title: err.error ?? "Upload failed", variant: "destructive" });
          return;
        }
        queryClient.invalidateQueries({ queryKey: getListSourcesQueryKey(notebookId) });
        setIsOpen(false);
        resetForm();
        toast({ title: "File uploaded and parsed" });
      } catch {
        toast({ title: "Upload failed", variant: "destructive" });
      } finally {
        setUploading(false);
      }
      return;
    }

    if (!title.trim() || !content.trim()) return;
    createSource.mutate(
      { id: notebookId, data: { title, type: mode, content } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSourcesQueryKey(notebookId) });
          setIsOpen(false);
          resetForm();
          toast({ title: "Source added" });
        },
        onError: () => {
          toast({ title: "Failed to add source", variant: "destructive" });
        },
      }
    );
  };

  const handleDelete = (sourceId: number) => {
    deleteSource.mutate(
      { id: notebookId, sourceId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSourcesQueryKey(notebookId) });
          toast({ title: "Source deleted" });
        },
      }
    );
  };

  const getTypeIcon = (t: string) => {
    switch (t) {
      case "url": return <LinkIcon size={16} />;
      case "note": return <StickyNote size={16} />;
      case "pdf": return <File size={16} />;
      case "excel": return <FileSpreadsheet size={16} />;
      default: return <FileText size={16} />;
    }
  };

  const tabs: { key: SourceMode; label: string; icon: React.ReactNode }[] = [
    { key: "text", label: "Text", icon: <FileText size={15} /> },
    { key: "url", label: "URL", icon: <LinkIcon size={15} /> },
    { key: "note", label: "Note", icon: <StickyNote size={15} /> },
    { key: "file", label: "File", icon: <Upload size={15} /> },
  ];

  if (isLoading) {
    return (
      <div className="p-6 flex justify-center">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-24 h-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          All Sources ({sources?.length || 0})
        </h2>
        <Sheet
          open={isOpen}
          onOpenChange={(v) => {
            setIsOpen(v);
            if (!v) resetForm();
          }}
        >
          <SheetTrigger asChild>
            <Button size="sm" className="rounded-full h-8 px-3 text-xs" data-testid="btn-add-source">
              <Plus size={14} className="mr-1" /> Add
            </Button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="h-[90vh] rounded-t-3xl border-t-border bg-card flex flex-col px-4 py-6"
          >
            <SheetHeader className="text-left mb-6 shrink-0">
              <SheetTitle className="font-serif text-xl">New Source</SheetTitle>
              <SheetDescription className="text-muted-foreground text-sm">
                Add text, a URL, a note, or upload a PDF / Excel file.
              </SheetDescription>
            </SheetHeader>

            <form onSubmit={handleAdd} className="flex flex-col flex-1 gap-4 overflow-hidden">
              <div className="grid grid-cols-4 gap-1 p-1 bg-muted rounded-lg shrink-0">
                {tabs.map(({ key, label, icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMode(key)}
                    className={`flex flex-col items-center justify-center gap-1 py-2 rounded-md text-xs font-medium transition-all ${
                      mode === key
                        ? "bg-background text-foreground shadow"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>

              {mode !== "file" ? (
                <>
                  <div className="shrink-0 space-y-2">
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Source Title"
                      className="bg-background border-border h-12"
                      autoFocus
                    />
                  </div>
                  <div className="flex-1 flex flex-col min-h-0">
                    <Textarea
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder={mode === "url" ? "https://..." : "Paste content here..."}
                      className="flex-1 resize-none bg-background border-border p-3 font-mono text-sm leading-relaxed"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={!title.trim() || !content.trim() || createSource.isPending}
                    className="h-12 shrink-0"
                  >
                    {createSource.isPending ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
                    Save Source
                  </Button>
                </>
              ) : (
                <>
                  <div className="shrink-0 space-y-2">
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Custom title (optional)"
                      className="bg-background border-border h-12"
                    />
                  </div>
                  <div
                    className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-primary/50 hover:bg-muted/50 transition-all"
                    onClick={() => fileRef.current?.click()}
                  >
                    {file ? (
                      <div className="text-center px-4">
                        <div className="text-3xl mb-2">
                          {file.name.endsWith(".pdf") ? "📄" : "📊"}
                        </div>
                        <p className="font-medium text-foreground text-sm">{file.name}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {(file.size / 1024).toFixed(1)} KB
                        </p>
                        <p className="text-xs text-primary mt-3">Tap to change file</p>
                      </div>
                    ) : (
                      <div className="text-center px-6">
                        <Upload size={32} className="mx-auto mb-3 text-muted-foreground" />
                        <p className="font-medium text-foreground text-sm mb-1">Upload a file</p>
                        <p className="text-xs text-muted-foreground">
                          PDF, Excel (.xlsx / .xls) or CSV
                        </p>
                      </div>
                    )}
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".pdf,.xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setFile(f);
                      }}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={!file || uploading}
                    className="h-12 shrink-0"
                  >
                    {uploading ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
                    {uploading ? "Uploading & Parsing..." : "Upload File"}
                  </Button>
                </>
              )}
            </form>
          </SheetContent>
        </Sheet>
      </div>

      {!sources?.length ? (
        <div className="flex flex-col items-center justify-center text-center py-12 px-4 rounded-xl border border-dashed border-border bg-card/50">
          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
            <File className="text-muted-foreground" size={20} />
          </div>
          <h3 className="font-medium mb-1">No sources yet</h3>
          <p className="text-sm text-muted-foreground max-w-[200px]">
            Add text, links, notes, or upload PDF/Excel files.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sources.map((source) => (
            <div
              key={source.id}
              className="flex flex-col bg-card border border-card-border rounded-xl p-4 gap-3 relative group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                  <div className="bg-muted p-2 rounded-md shrink-0">
                    {getTypeIcon(source.type)}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-medium text-foreground text-sm line-clamp-1 truncate">
                      {source.title}
                    </h4>
                    <span className="text-xs text-muted-foreground uppercase tracking-wide">
                      {source.type}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(source.id)}
                  disabled={deleteSource.isPending}
                  className="text-muted-foreground hover:text-destructive transition-colors p-1 shrink-0"
                >
                  {deleteSource.isPending ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                </button>
              </div>
              <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed opacity-80">
                {source.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
