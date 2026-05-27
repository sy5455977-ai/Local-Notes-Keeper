import { useState } from "react";
import { useListSources, useCreateSource, useDeleteSource, getListSourcesQueryKey, Source } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from "@/components/ui/sheet";
import { FileText, Link as LinkIcon, StickyNote, Plus, Trash2, Loader2, File } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

export default function SourcesTab({ notebookId }: { notebookId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: sources, isLoading } = useListSources(notebookId, {
    query: { enabled: !!notebookId, queryKey: getListSourcesQueryKey(notebookId) }
  });

  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"text" | "url" | "note">("text");
  const [content, setContent] = useState("");

  const createSource = useCreateSource();
  const deleteSource = useDeleteSource();

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    createSource.mutate(
      { id: notebookId, data: { title, type, content } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSourcesQueryKey(notebookId) });
          // also invalidate notebook summary if exists? (let's keep simple)
          setIsOpen(false);
          setTitle("");
          setContent("");
          toast({ title: "Source added" });
        },
        onError: () => {
          toast({ title: "Failed to add source", variant: "destructive" });
        }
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
        }
      }
    );
  };

  const getTypeIcon = (t: string) => {
    switch (t) {
      case "url": return <LinkIcon size={16} />;
      case "note": return <StickyNote size={16} />;
      case "text": default: return <FileText size={16} />;
    }
  };

  if (isLoading) {
    return <div className="p-6 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  }

  return (
    <div className="p-4 pb-24 h-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">All Sources ({sources?.length || 0})</h2>
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button size="sm" className="rounded-full h-8 px-3 text-xs" data-testid="btn-add-source">
              <Plus size={14} className="mr-1" /> Add
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="h-[85vh] rounded-t-3xl border-t-border bg-card flex flex-col px-4 py-6">
            <SheetHeader className="text-left mb-6 shrink-0">
              <SheetTitle className="font-serif text-xl">New Source</SheetTitle>
              <SheetDescription className="text-muted-foreground text-sm">Add material to ground your notebook.</SheetDescription>
            </SheetHeader>
            <form onSubmit={handleAdd} className="flex flex-col flex-1 gap-5 overflow-hidden">
              <div className="flex gap-2 p-1 bg-muted rounded-lg shrink-0">
                {(["text", "url", "note"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-all ${
                      type === t ? "bg-background text-foreground shadow" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {getTypeIcon(t)}
                    <span className="capitalize">{t}</span>
                  </button>
                ))}
              </div>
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
                  placeholder={type === "url" ? "https://..." : "Paste content here..."}
                  className="flex-1 resize-none bg-background border-border p-3 font-mono text-sm leading-relaxed"
                />
              </div>
              <Button type="submit" disabled={!title.trim() || !content.trim() || createSource.isPending} className="h-12 shrink-0">
                {createSource.isPending ? <Loader2 className="animate-spin mr-2" /> : null}
                Save Source
              </Button>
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
          <p className="text-sm text-muted-foreground max-w-[200px]">Add text, links, or notes to give the AI context.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sources.map(source => (
            <div key={source.id} className="flex flex-col bg-card border border-card-border rounded-xl p-4 gap-3 relative group">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                  <div className="bg-muted p-2 rounded-md shrink-0">
                    {getTypeIcon(source.type)}
                  </div>
                  <h4 className="font-medium text-foreground text-sm line-clamp-1 truncate">{source.title}</h4>
                </div>
                <button 
                  onClick={() => handleDelete(source.id)}
                  disabled={deleteSource.isPending}
                  className="text-muted-foreground hover:text-destructive transition-colors p-1"
                >
                  {deleteSource.isPending ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed opacity-80">{source.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}