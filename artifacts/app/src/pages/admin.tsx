import { useState, useEffect } from "react";
import { useAuth } from "@/context/auth";
import { useLocation, Link } from "wouter";
import { ArrowLeft, RefreshCw, Ban, CheckCircle2, Circle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format, formatDistanceToNow } from "date-fns";

interface AdminUser {
  id: number;
  email: string;
  username: string;
  isBanned: boolean;
  isOnline: boolean;
  lastSeen: string | null;
  createdAt: string;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function AdminPanel() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [banningId, setBanningId] = useState<number | null>(null);

  useEffect(() => {
    if (!user?.isAdmin) {
      setLocation("/");
      return;
    }
    fetchUsers();
  }, [user]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${BASE}/api/admin/users`, { credentials: "include" });
      if (r.ok) {
        const data = await r.json();
        setUsers(data);
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleBan = async (userId: number) => {
    setBanningId(userId);
    try {
      const r = await fetch(`${BASE}/api/admin/users/${userId}/ban`, {
        method: "POST",
        credentials: "include",
      });
      if (r.ok) {
        const { isBanned } = await r.json();
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, isBanned } : u))
        );
      }
    } finally {
      setBanningId(null);
    }
  };

  if (!user?.isAdmin) return null;

  return (
    <div className="flex flex-col min-h-[100dvh] bg-background">
      <header className="flex items-center gap-3 px-4 py-4 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <Link
          href="/"
          className="p-2 -ml-2 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <h1 className="font-serif font-semibold text-lg">Admin Panel</h1>
          <p className="text-xs text-muted-foreground">{users.length} users registered</p>
        </div>
        <button
          onClick={fetchUsers}
          className="p-2 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors"
        >
          <RefreshCw size={18} />
        </button>
      </header>

      <main className="flex-1 p-4 space-y-3 pb-10">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="animate-spin text-primary" size={28} />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No users yet.
          </div>
        ) : (
          users.map((u) => (
            <div
              key={u.id}
              className={`bg-card border rounded-xl p-4 ${
                u.isBanned ? "border-destructive/30 opacity-60" : "border-card-border"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="font-medium text-foreground text-sm">@{u.username}</span>
                    {u.isOnline ? (
                      <span className="flex items-center gap-1 text-xs text-green-400 font-medium">
                        <Circle size={7} className="fill-green-400" />
                        Online
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Circle size={7} className="fill-muted-foreground/40" />
                        {u.lastSeen
                          ? `${formatDistanceToNow(new Date(u.lastSeen))} ago`
                          : "Never"}
                      </span>
                    )}
                    {u.isBanned && (
                      <Badge variant="destructive" className="text-xs h-5 px-1.5">Banned</Badge>
                    )}
                    {u.email === "sy5455977@gmail.com" && (
                      <Badge className="text-xs h-5 px-1.5 bg-primary/20 text-primary border-primary/30">Admin</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    Joined {format(new Date(u.createdAt), "MMM d, yyyy")}
                  </p>
                </div>
                {u.email !== "sy5455977@gmail.com" && (
                  <Button
                    size="sm"
                    variant={u.isBanned ? "outline" : "destructive"}
                    className="shrink-0 h-8 text-xs rounded-lg"
                    onClick={() => toggleBan(u.id)}
                    disabled={banningId === u.id}
                  >
                    {banningId === u.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : u.isBanned ? (
                      <>
                        <CheckCircle2 size={14} className="mr-1" /> Unban
                      </>
                    ) : (
                      <>
                        <Ban size={14} className="mr-1" /> Ban
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </main>
    </div>
  );
}
