import { useListNotebooks } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Plus, BookOpen, Shield, LogOut } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";

export default function Home() {
  const { data: notebooks, isLoading } = useListNotebooks();
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();

  const handleLogout = async () => {
    await logout();
    setLocation("/login");
  };

  return (
    <div className="flex flex-col min-h-[100dvh] p-6">
      <header className="flex items-center justify-between py-4 mb-2">
        <div className="flex-1">
          <h1 className="text-2xl font-serif font-semibold">PocketNotebook</h1>
          {user && (
            <p className="text-xs text-muted-foreground mt-0.5">@{user.username}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleLogout}
            className="flex items-center justify-center w-9 h-9 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Sign out"
          >
            <LogOut size={17} />
          </button>
          <Link
            href="/notebooks/new"
            className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            data-testid="link-new-notebook"
          >
            <Plus size={20} />
          </Link>
        </div>
      </header>

      {user?.isAdmin && (
        <Link
          href="/admin"
          className="flex items-center gap-3 mb-6 bg-primary/10 border border-primary/25 rounded-xl px-4 py-3 hover:bg-primary/15 transition-colors"
        >
          <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
            <Shield size={16} className="text-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold text-primary">Admin Panel</p>
            <p className="text-xs text-muted-foreground">Manage users &amp; activity</p>
          </div>
        </Link>
      )}

      <main className="flex-1">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))}
          </div>
        ) : notebooks?.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <div className="w-16 h-16 mb-4 rounded-2xl bg-muted flex items-center justify-center">
              <BookOpen size={24} className="text-muted-foreground" />
            </div>
            <h2 className="text-lg font-medium text-foreground mb-2">No notebooks yet</h2>
            <p className="text-sm text-muted-foreground max-w-[240px]">
              Create your first notebook to start collecting ideas and chatting with them.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {notebooks?.map((nb) => (
              <Link
                key={nb.id}
                href={`/notebooks/${nb.id}`}
                className="block relative bg-card hover:bg-card/80 border border-card-border rounded-xl p-4 transition-colors group cursor-pointer"
                data-testid={`card-notebook-${nb.id}`}
              >
                <div className="text-3xl mb-3">{nb.emoji || "📔"}</div>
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
