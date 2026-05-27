import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateNotebook, getListNotebooksQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

const EMOJI_OPTIONS = ["📔", "📝", "🧠", "💡", "🔍", "📚", "🎨", "🔬", "🪴", "☕", "🌌", "🚀"];

export default function NewNotebook() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState(EMOJI_OPTIONS[0]);

  const createNotebook = useCreateNotebook();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    createNotebook.mutate(
      { data: { title, emoji } },
      {
        onSuccess: (notebook) => {
          queryClient.invalidateQueries({ queryKey: getListNotebooksQueryKey() });
          toast({ title: "Notebook created", description: "Your new workspace is ready." });
          setLocation(`/notebooks/${notebook.id}`);
        },
        onError: () => {
          toast({ title: "Failed to create notebook", variant: "destructive" });
        }
      }
    );
  };

  return (
    <div className="flex flex-col min-h-[100dvh] bg-background">
      <header className="flex items-center p-4 border-b border-border">
        <Link href="/" className="mr-4 text-muted-foreground hover:text-foreground transition-colors p-2 -ml-2 rounded-full hover:bg-muted" data-testid="btn-back">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="font-semibold font-serif text-lg">New Notebook</h1>
      </header>

      <main className="flex-1 p-6">
        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="space-y-3">
            <Label htmlFor="title" className="text-muted-foreground text-xs uppercase tracking-wider font-semibold">Name your space</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Roman Architecture, Startup Ideas..."
              className="text-lg bg-card border-card-border h-14"
              autoFocus
              data-testid="input-notebook-title"
            />
          </div>

          <div className="space-y-3">
            <Label className="text-muted-foreground text-xs uppercase tracking-wider font-semibold">Choose an icon</Label>
            <div className="grid grid-cols-6 gap-3">
              {EMOJI_OPTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  className={`text-2xl h-14 rounded-xl flex items-center justify-center transition-all ${
                    emoji === e 
                      ? "bg-primary text-primary-foreground scale-110 shadow-lg" 
                      : "bg-card border border-card-border hover:bg-card/80"
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          <Button 
            type="submit" 
            className="w-full h-14 text-base rounded-xl font-medium mt-8" 
            disabled={!title.trim() || createNotebook.isPending}
            data-testid="btn-submit-notebook"
          >
            {createNotebook.isPending ? <Loader2 className="animate-spin mr-2" /> : null}
            Create Notebook
          </Button>
        </form>
      </main>
    </div>
  );
}