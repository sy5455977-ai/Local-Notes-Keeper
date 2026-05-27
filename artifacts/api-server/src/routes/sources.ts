import { Router } from "express";
import { db } from "@workspace/db";
import { sourcesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  CreateSourceParams,
  CreateSourceBody,
  DeleteSourceParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/notebooks/:id/sources", async (req, res) => {
  const notebookId = Number(req.params.id);
  if (isNaN(notebookId)) {
    res.status(400).json({ error: "Invalid notebook id" });
    return;
  }
  const sources = await db
    .select()
    .from(sourcesTable)
    .where(eq(sourcesTable.notebookId, notebookId))
    .orderBy(sourcesTable.createdAt);
  res.json(sources);
});

router.post("/notebooks/:id/sources", async (req, res) => {
  const paramsParsed = CreateSourceParams.safeParse({ id: Number(req.params.id) });
  if (!paramsParsed.success) {
    res.status(400).json({ error: "Invalid notebook id" });
    return;
  }
  const bodyParsed = CreateSourceBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const { id: notebookId } = paramsParsed.data;
  const { title, type, content } = bodyParsed.data;
  const [source] = await db
    .insert(sourcesTable)
    .values({ notebookId, title, type, content })
    .returning();
  res.status(201).json(source);
});

router.delete("/notebooks/:id/sources/:sourceId", async (req, res) => {
  const parsed = DeleteSourceParams.safeParse({
    id: Number(req.params.id),
    sourceId: Number(req.params.sourceId),
  });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }
  const { id: notebookId, sourceId } = parsed.data;
  const deleted = await db
    .delete(sourcesTable)
    .where(and(eq(sourcesTable.id, sourceId), eq(sourcesTable.notebookId, notebookId)))
    .returning();
  if (!deleted.length) {
    res.status(404).json({ error: "Source not found" });
    return;
  }
  res.status(204).send();
});

export default router;
