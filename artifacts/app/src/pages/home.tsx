import { useListNotebooks } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Plus, BookOpen } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function Home() {
  const { data: notebooks, isLoading } = useListNotebooks();

  return (
    <div className="flex flex-col min-h-[100dvh] p-6">
      <header className="flex items-center justify-between py-4 mb-6">
        <h1 className="text-2xl font-serif font-semibold">PocketNotebook</h1>
        <Link href="/notebooks/new" className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors" data-testid="link-new-notebook">
          <Plus size={20} />
        </Link>
      </header>

      <main className="flex-1">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))}
          </div>
        ) : notebooks?.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <div className="w-16 h-16 mb-4 rounded-2xl bg-muted flex items-center justify-center">
              <BookOpen size={24} className="text-muted-foreground" />
            </div>
            <h2 className="text-lg font-medium text-foreground mb-2">No notebooks yet</h2>
            <p className="text-sm text-muted-foreground max-w-[240px]">Create your first notebook to start collecting ideas and chatting with them.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {notebooks?.map(nb => (
              <Link key={nb.id} href={`/notebooks/${nb.id}`} className="block relative bg-card hover:bg-card/80 border border-card-border rounded-xl p-4 transition-colors group cursor-pointer" data-testid={`card-notebook-${nb.id}`}>
                <div className="text-3xl mb-3">
                  {nb.emoji || "📔"}
                </div>
                <h3 className="font-medium text-foreground mb-1 line-clamp-1">{nb.title}</h3>
                <div className="flex items-center text-xs text-muted-foreground space-x-2">
                  <span>{nb.sourceCount} sources</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
