import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq, ne } from "drizzle-orm";

const router = Router();
const ADMIN_EMAIL = "sy5455977@gmail.com";

function isOnline(lastSeen: Date | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000;
}

router.get("/admin/users", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const [admin] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.session.userId));

  if (!admin || admin.email !== ADMIN_EMAIL) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const users = await db.select().from(usersTable);

  res.json(
    users.map((u) => ({
      id: u.id,
      email: u.email,
      username: u.username,
      isBanned: u.isBanned,
      lastSeen: u.lastSeen,
      isOnline: isOnline(u.lastSeen),
      createdAt: u.createdAt,
    }))
  );
});

router.post("/admin/users/:id/ban", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const [admin] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.session.userId));

  if (!admin || admin.email !== ADMIN_EMAIL) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const targetId = Number(req.params.id);
  if (isNaN(targetId)) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }

  const [target] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, targetId));

  if (!target) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (target.email === ADMIN_EMAIL) {
    res.status(400).json({ error: "Cannot ban admin" });
    return;
  }

  const newBanned = !target.isBanned;
  await db
    .update(usersTable)
    .set({ isBanned: newBanned })
    .where(eq(usersTable.id, targetId));

  res.json({ id: targetId, isBanned: newBanned });
});

export default router;
