import { Router } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { createRequire } from "module";
import { db } from "@workspace/db";
import { sourcesTable } from "@workspace/db";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

// pdf-parse is CommonJS — must use createRequire in ESM context
const require = createRequire(import.meta.url);

async function extractPdfText(buffer: Buffer): Promise<string> {
  // pdf-parse v2: class-based API — new PDFParse({ data: buffer }).getText()
  const { PDFParse } = require("pdf-parse") as {
    PDFParse: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string }> };
  };
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  const text = result.text?.trim() ?? "";
  if (!text) throw new Error("No readable text found in PDF");
  return text;
}

function extractExcelText(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const lines: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(ws);
    if (csv.trim()) {
      lines.push(`=== Sheet: ${sheetName} ===\n${csv}`);
    }
  }
  return lines.join("\n\n").trim();
}

router.post("/notebooks/:id/sources/upload", upload.single("file"), async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const notebookId = Number(req.params.id);
  if (isNaN(notebookId)) {
    res.status(400).json({ error: "Invalid notebook id" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  const { originalname, mimetype, buffer } = req.file;
  const title = (req.body.title as string | undefined) || originalname;
  const nameLower = originalname.toLowerCase();

  let content = "";
  let type = "text";

  try {
    if (mimetype === "application/pdf" || nameLower.endsWith(".pdf")) {
      content = await extractPdfText(buffer);
      type = "pdf";
    } else if (
      mimetype === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      mimetype === "application/vnd.ms-excel" ||
      nameLower.endsWith(".xlsx") ||
      nameLower.endsWith(".xls")
    ) {
      content = extractExcelText(buffer);
      type = "excel";
    } else if (nameLower.endsWith(".csv") || mimetype === "text/csv") {
      content = buffer.toString("utf-8");
      type = "excel";
    } else if (nameLower.endsWith(".txt") || mimetype === "text/plain") {
      content = buffer.toString("utf-8");
      type = "text";
    } else {
      res.status(400).json({ error: "Unsupported file type. Supported: PDF, Excel (.xlsx/.xls), CSV, TXT." });
      return;
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to parse file content";
    res.status(500).json({ error: `Parse error: ${msg}` });
    return;
  }

  if (!content || content.length < 10) {
    res.status(422).json({ error: "No readable text content found in the file" });
    return;
  }

  const [source] = await db
    .insert(sourcesTable)
    .values({ notebookId, title, type, content })
    .returning();

  res.status(201).json(source);
});

export default router;
