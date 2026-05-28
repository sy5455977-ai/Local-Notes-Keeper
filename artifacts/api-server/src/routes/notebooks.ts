import { Router } from "express";
import { db } from "@workspace/db";
import { notebooksTable, sourcesTable } from "@workspace/db";
import { eq, count, and } from "drizzle-orm";
import {
  CreateNotebookBody,
  UpdateNotebookBody,
  GetNotebookParams,
  UpdateNotebookParams,
  DeleteNotebookParams,
  GetNotebookSummaryParams,
} from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

router.get("/notebooks", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const userId = req.session.userId;

  const rows = await db
    .select({
      id: notebooksTable.id,
      title: notebooksTable.title,
      emoji: notebooksTable.emoji,
      createdAt: notebooksTable.createdAt,
      updatedAt: notebooksTable.updatedAt,
    })
    .from(notebooksTable)
    .where(eq(notebooksTable.userId, userId))
    .orderBy(notebooksTable.updatedAt);

  const withCounts = await Promise.all(
    rows.map(async (nb) => {
      const [{ value }] = await db
        .select({ value: count() })
        .from(sourcesTable)
        .where(eq(sourcesTable.notebookId, nb.id));
      return { ...nb, sourceCount: Number(value) };
    })
  );

  res.json(withCounts);
});

router.post("/notebooks", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const parsed = CreateNotebookBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const { title, emoji } = parsed.data;
  const [notebook] = await db
    .insert(notebooksTable)
    .values({ title, emoji: emoji ?? null, userId: req.session.userId })
    .returning();
  res.status(201).json({ ...notebook, sourceCount: 0 });
});

router.get("/notebooks/:id", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const parsed = GetNotebookParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { id } = parsed.data;
  const [notebook] = await db
    .select()
    .from(notebooksTable)
    .where(and(eq(notebooksTable.id, id), eq(notebooksTable.userId, req.session.userId)));
  if (!notebook) {
    res.status(404).json({ error: "Notebook not found" });
    return;
  }
  const sources = await db
    .select()
    .from(sourcesTable)
    .where(eq(sourcesTable.notebookId, id))
    .orderBy(sourcesTable.createdAt);
  res.json({ ...notebook, sourceCount: sources.length, sources });
});

router.patch("/notebooks/:id", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const paramsParsed = UpdateNotebookParams.safeParse({ id: Number(req.params.id) });
  if (!paramsParsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const bodyParsed = UpdateNotebookBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const { id } = paramsParsed.data;
  const updates: Record<string, unknown> = {};
  if (bodyParsed.data.title !== undefined) updates.title = bodyParsed.data.title;
  if (bodyParsed.data.emoji !== undefined) updates.emoji = bodyParsed.data.emoji;
  const [updated] = await db
    .update(notebooksTable)
    .set(updates)
    .where(and(eq(notebooksTable.id, id), eq(notebooksTable.userId, req.session.userId)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Notebook not found" });
    return;
  }
  const [{ value }] = await db
    .select({ value: count() })
    .from(sourcesTable)
    .where(eq(sourcesTable.notebookId, id));
  res.json({ ...updated, sourceCount: Number(value) });
});

router.delete("/notebooks/:id", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const parsed = DeleteNotebookParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { id } = parsed.data;
  const deleted = await db
    .delete(notebooksTable)
    .where(and(eq(notebooksTable.id, id), eq(notebooksTable.userId, req.session.userId)))
    .returning();
  if (!deleted.length) {
    res.status(404).json({ error: "Notebook not found" });
    return;
  }
  res.status(204).send();
});

router.get("/notebooks/:id/summary", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const parsed = GetNotebookSummaryParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { id } = parsed.data;
  const [notebook] = await db
    .select()
    .from(notebooksTable)
    .where(and(eq(notebooksTable.id, id), eq(notebooksTable.userId, req.session.userId)));
  if (!notebook) {
    res.status(404).json({ error: "Notebook not found" });
    return;
  }
  const sources = await db
    .select()
    .from(sourcesTable)
    .where(eq(sourcesTable.notebookId, id));
  if (!sources.length) {
    res.json({
      notebookId: id,
      summary: "No sources added yet. Add some sources to generate a summary.",
      keyTopics: [],
      generatedAt: new Date().toISOString(),
    });
    return;
  }
  const sourcesText = sources
    .map((s) => `[${s.title}] (${s.type}): ${s.content}`)
    .join("\n\n");
  const response = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    max_completion_tokens: 1024,
    messages: [
      {
        role: "system",
        content: `You are a research assistant. Analyze the provided sources and return a JSON response with:
- "summary": a concise 2-3 paragraph overview
- "keyTopics": an array of 5-8 key topic strings

Return only valid JSON, no markdown.`,
      },
      {
        role: "user",
        content: `Notebook: "${notebook.title}"\n\nSources:\n${sourcesText.slice(0, 6000)}`,
      },
    ],
  });
  const rawContent = response.choices[0]?.message?.content ?? "{}";
  let parsed2: { summary?: string; keyTopics?: string[] } = {};
  try {
    parsed2 = JSON.parse(rawContent);
  } catch {
    parsed2 = { summary: rawContent, keyTopics: [] };
  }
  res.json({
    notebookId: id,
    summary: parsed2.summary ?? "",
    keyTopics: parsed2.keyTopics ?? [],
    generatedAt: new Date().toISOString(),
  });
});

export default router;
