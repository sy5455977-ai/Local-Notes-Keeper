import { useGetNotebookSummary, getGetNotebookSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, BookOpen } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function StudioTab({ notebookId }: { notebookId: number }) {
  const queryClient = useQueryClient();
  const { data: summary, isLoading, refetch, isFetching } = useGetNotebookSummary(notebookId, {
    query: { enabled: !!notebookId, queryKey: getGetNotebookSummaryQueryKey(notebookId), retry: false }
  });

  const handleGenerate = () => {
    // The GET endpoint generates it if not exists, or we can just refetch.
    // Assuming GET /api/notebooks/:id/summary auto-generates or re-generates on demand, or we might need a POST.
    // Based on API spec, GET /summary generates it. 
    // We invalidate to force refetch which triggers generation on the server.
    queryClient.invalidateQueries({ queryKey: getGetNotebookSummaryQueryKey(notebookId) });
    refetch();
  };

  if (isLoading || isFetching) {
    return (
      <div className="p-6 space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-[80%]" />
        </div>
        <div className="space-y-2 mt-8">
          <Skeleton className="h-6 w-24 mb-4" />
          <div className="flex gap-2 flex-wrap">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-8 w-20 rounded-full" />)}
          </div>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6">
        <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mb-4 text-accent">
          <Sparkles size={28} />
        </div>
        <h3 className="font-serif text-xl font-medium mb-2">Notebook Studio</h3>
        <p className="text-muted-foreground text-sm max-w-[260px] mb-6">Generate an AI summary and extract key topics from all your collected sources.</p>
        <Button onClick={handleGenerate} className="rounded-full h-12 px-6">
          <Sparkles size={16} className="mr-2" />
          Generate Overview
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 h-full overflow-y-auto pb-20">
      <div className="bg-card border border-card-border rounded-2xl p-6 shadow-sm mb-6">
        <h3 className="font-serif text-lg font-medium mb-4 flex items-center gap-2">
          <BookOpen size={18} className="text-primary" />
          Executive Summary
        </h3>
        <p className="text-muted-foreground leading-relaxed text-[15px] whitespace-pre-wrap">
          {summary.summary}
        </p>
        <p className="text-xs text-muted-foreground/60 mt-4 pt-4 border-t border-border">
          Generated {format(new Date(summary.generatedAt), "MMM d, yyyy 'at' h:mm a")}
        </p>
      </div>

      {summary.keyTopics && summary.keyTopics.length > 0 && (
        <div className="mb-6">
          <h3 className="font-serif text-lg font-medium mb-4 flex items-center gap-2">
            <Sparkles size={18} className="text-primary" />
            Key Topics
          </h3>
          <div className="flex flex-wrap gap-2">
            {summary.keyTopics.map((topic, i) => (
              <div key={i} className="bg-muted text-foreground px-3 py-1.5 rounded-md text-sm font-medium border border-border/50">
                {topic}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-center mt-8">
        <Button variant="outline" onClick={handleGenerate} className="rounded-full bg-background">
          <Sparkles size={16} className="mr-2 text-primary" />
          Regenerate
        </Button>
      </div>
    </div>
  );
}