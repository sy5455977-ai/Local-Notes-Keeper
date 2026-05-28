import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/context/auth";
import { useLocation, Link } from "wouter";
import { ArrowLeft, RefreshCw, Ban, CheckCircle2, Loader2, Search, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow, format, subWeeks, startOfWeek } from "date-fns";

interface AdminUser {
  id: number;
  email: string;
  username: string;
  password: string;
  isBanned: boolean;
  isOnline: boolean;
  isAdmin: boolean;
  lastSeen: string | null;
  createdAt: string;
}

interface Stats {
  totalUsers: number;
  onlineNow: number;
  newThisWeek: number;
  totalMessages: number;
  weekly: { week: string; count: number }[];
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function MiniLineChart({ data }: { data: { week: string; count: number }[] }) {
  const W = 320, H = 80, PAD = 28;
  const maxVal = Math.max(...data.map(d => d.count), 1);
  const pts = data.map((d, i) => {
    const x = PAD + (i / (data.length - 1)) * (W - PAD * 2);
    const y = H - PAD - (d.count / maxVal) * (H - PAD * 2);
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${H - PAD} L ${pts[0].x} ${H - PAD} Z`;

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="overflow-visible">
      <defs>
        <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d4a017" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#d4a017" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#chartGrad)" />
      <path d={linePath} fill="none" stroke="#d4a017" strokeWidth="2" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="3.5" fill="#d4a017" />
          <text x={p.x} y={H - 4} textAnchor="middle" fontSize="9" fill="#6b7280">{p.week}</text>
          {p.count > 0 && (
            <text x={p.x} y={p.y - 7} textAnchor="middle" fontSize="9" fill="#d4a017" fontWeight="600">{p.count}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function AdminPanel() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [banningId, setBanningId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!user?.isAdmin) { setLocation("/"); return; }
    fetchAll();
  }, [user]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [usersRes, statsRes] = await Promise.all([
        fetch(`${BASE}/api/admin/users`, { credentials: "include" }),
        fetch(`${BASE}/api/admin/stats`, { credentials: "include" }),
      ]);
      if (usersRes.ok) setUsers(await usersRes.json());
      if (statsRes.ok) setStats(await statsRes.json());
    } finally {
      setLoading(false);
    }
  };

  const toggleBan = async (userId: number) => {
    setBanningId(userId);
    try {
      const r = await fetch(`${BASE}/api/admin/users/${userId}/ban`, {
        method: "POST", credentials: "include",
      });
      if (r.ok) {
        const { isBanned } = await r.json();
        setUsers(prev => prev.map(u => u.id === userId ? { ...u, isBanned } : u));
      }
    } finally {
      setBanningId(null);
    }
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return users;
    const q = search.toLowerCase();
    return users.filter(u =>
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  }, [users, search]);

  if (!user?.isAdmin) return null;

  const statCards = [
    { label: "Total Users", value: stats?.totalUsers ?? 0, color: "#3b82f6" },
    { label: "Online Now", value: stats?.onlineNow ?? 0, color: "#22c55e" },
    { label: "New This Week", value: stats?.newThisWeek ?? 0, color: "#d4a017" },
    { label: "Total Messages", value: stats?.totalMessages ?? 0, color: "#a855f7" },
  ];

  return (
    <div className="flex flex-col min-h-[100dvh] bg-background">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 py-4 border-b border-border bg-background/90 backdrop-blur-sm sticky top-0 z-10">
        <Link href="/" className="p-2 -ml-2 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <h1 className="font-serif font-semibold text-lg flex items-center gap-2">
            <Shield size={18} className="text-primary" /> Admin Panel
          </h1>
        </div>
        <button onClick={fetchAll} className="p-2 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors">
          <RefreshCw size={18} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto pb-10">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 gap-3 p-4">
          {statCards.map(card => (
            <div key={card.label} className="bg-card border border-card-border rounded-xl p-3 flex flex-col gap-1">
              <p className="text-xs text-muted-foreground">{card.label}</p>
              <p className="text-2xl font-bold" style={{ color: card.color }}>{card.value}</p>
            </div>
          ))}
        </div>

        {/* Weekly Growth Chart */}
        {stats?.weekly && (
          <div className="mx-4 mb-4 bg-card border border-card-border rounded-xl p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Weekly User Growth (7 Weeks)
            </p>
            <MiniLineChart data={stats.weekly} />
          </div>
        )}

        {/* Search */}
        <div className="mx-4 mb-3 relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search users..."
            className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 transition-colors"
          />
        </div>

        {/* Users Table Header */}
        <div className="mx-4 mb-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            All Users ({filtered.length})
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary" size={28} /></div>
        ) : (
          <div className="mx-4 space-y-2">
            {/* Column headers */}
            <div className="grid grid-cols-[1fr_80px_70px_32px] gap-2 px-3 py-1">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">User</span>
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Password</span>
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Status</span>
              <span></span>
            </div>

            {filtered.map(u => (
              <div key={u.id} className={`bg-card border rounded-xl px-3 py-2.5 grid grid-cols-[1fr_80px_70px_32px] gap-2 items-center ${u.isBanned ? "border-destructive/30 opacity-70" : "border-card-border"}`}>
                {/* User info */}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-foreground text-xs">@{u.username}</span>
                    {u.isBanned && (
                      <span className="text-[9px] font-bold text-red-400 bg-red-400/10 border border-red-400/30 px-1.5 py-0.5 rounded-full">Banned</span>
                    )}
                    {u.isAdmin && (
                      <span className="text-[9px] font-bold text-primary bg-primary/10 border border-primary/30 px-1.5 py-0.5 rounded-full">Admin</span>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate">{u.email}</p>
                  <p className="text-[10px] text-muted-foreground/50">
                    {u.lastSeen
                      ? u.isOnline ? "Now" : formatDistanceToNow(new Date(u.lastSeen), { addSuffix: true })
                      : "Never"}
                  </p>
                </div>

                {/* Password */}
                <span className="text-[10px] font-mono text-muted-foreground truncate">{u.password}</span>

                {/* Status */}
                <div className="flex items-center gap-1">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${u.isOnline ? "bg-green-400" : "bg-gray-500"}`} />
                  <span className={`text-[10px] font-medium ${u.isOnline ? "text-green-400" : "text-muted-foreground"}`}>
                    {u.isOnline ? "Online" : "Offline"}
                  </span>
                </div>

                {/* Action */}
                {!u.isAdmin ? (
                  <button
                    onClick={() => toggleBan(u.id)}
                    disabled={banningId === u.id}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                      u.isBanned
                        ? "bg-green-500/10 text-green-400 hover:bg-green-500/20"
                        : "bg-destructive/10 text-destructive hover:bg-destructive/20"
                    }`}
                    title={u.isBanned ? "Unban" : "Ban"}
                  >
                    {banningId === u.id ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : u.isBanned ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <Ban size={14} />
                    )}
                  </button>
                ) : <div />}
              </div>
            ))}

            {filtered.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">No users found.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
