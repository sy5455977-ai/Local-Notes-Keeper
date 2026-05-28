import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable, messagesTable } from "@workspace/db";
import { eq, gte, count } from "drizzle-orm";
import { ADMIN_EMAIL } from "./auth";

const router = Router();

function isOnline(lastSeen: Date | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000;
}

async function requireAdmin(req: Parameters<Parameters<typeof router.get>[1]>[0], res: Parameters<Parameters<typeof router.get>[1]>[1]): Promise<boolean> {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return false;
  }
  const [admin] = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId));
  if (!admin || admin.email !== ADMIN_EMAIL) {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}

router.get("/admin/stats", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const users = await db.select().from(usersTable);
  const totalUsers = users.length;
  const onlineNow = users.filter(u => isOnline(u.lastSeen)).length;

  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const newThisWeek = users.filter(u => new Date(u.createdAt) >= oneWeekAgo).length;

  const [{ value: totalMessages }] = await db.select({ value: count() }).from(messagesTable);

  // Weekly growth: users created each of the past 7 weeks
  const weekly: { week: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - i * 7 - 6);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const cnt = users.filter(u => {
      const d = new Date(u.createdAt);
      return d >= weekStart && d <= weekEnd;
    }).length;

    const label = weekStart.toLocaleDateString("en", { month: "short", day: "numeric" });
    weekly.push({ week: label, count: cnt });
  }

  res.json({ totalUsers, onlineNow, newThisWeek, totalMessages: Number(totalMessages), weekly });
});

router.get("/admin/users", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const users = await db.select().from(usersTable).orderBy(usersTable.createdAt);

  res.json(
    users.map((u) => ({
      id: u.id,
      email: u.email,
      username: u.username,
      password: u.password ?? "—",
      isBanned: u.isBanned,
      lastSeen: u.lastSeen,
      isOnline: isOnline(u.lastSeen),
      createdAt: u.createdAt,
      isAdmin: u.email === ADMIN_EMAIL,
    }))
  );
});

router.post("/admin/users/:id/ban", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const targetId = Number(req.params.id);
  if (isNaN(targetId)) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }

  const [target] = await db.select().from(usersTable).where(eq(usersTable.id, targetId));
  if (!target) { res.status(404).json({ error: "User not found" }); return; }
  if (target.email === ADMIN_EMAIL) { res.status(400).json({ error: "Cannot ban admin" }); return; }

  const newBanned = !target.isBanned;
  await db.update(usersTable).set({ isBanned: newBanned }).where(eq(usersTable.id, targetId));
  res.json({ id: targetId, isBanned: newBanned });
});

export default router;
