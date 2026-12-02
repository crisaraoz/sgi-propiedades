import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { DocumentCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { env } from "../env.js";

const MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const categorySchema = z.nativeEnum(DocumentCategory);

function getUploadRoot() {
  return path.isAbsolute(env.UPLOAD_DIR)
    ? env.UPLOAD_DIR
    : path.resolve(process.cwd(), env.UPLOAD_DIR);
}

function safeFileName(name: string): string {
  const base = path.basename(name);
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
  return cleaned || "file";
}

const upload = multer({
  storage: multer.diskStorage({
    destination: async (req, _file, cb) => {
      const propertyId = req.body?.propertyId as string | undefined;
      if (!propertyId) {
        cb(new Error("Missing propertyId"), "");
        return;
      }
      const dir = path.join(getUploadRoot(), propertyId);
      try {
        await fs.mkdir(dir, { recursive: true });
        cb(null, dir);
      } catch (err) {
        cb(err as Error, "");
      }
    },
    filename: (_req, file, cb) => {
      cb(null, `${randomUUID()}-${safeFileName(file.originalname)}`);
    },
  }),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error("Invalid file type") as Error & { statusCode?: number };
      err.statusCode = 400;
      cb(err);
    }
  },
});

function handleUploadError(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "File too large" });
    }
    return res.status(400).json({ error: "Invalid upload" });
  }
  if (err instanceof Error && err.message === "Invalid file type") {
    return res.status(400).json({ error: "Invalid file type" });
  }
  next(err);
}

export const documentsRouter = Router();

documentsRouter.use(requireAuth);

documentsRouter.get("/", async (req, res, next) => {
  try {
    const propertyId = z.string().min(1).safeParse(req.query.propertyId);
    if (!propertyId.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const documents = await prisma.document.findMany({
      where: { propertyId: propertyId.data },
      orderBy: { createdAt: "desc" },
    });
    res.json(documents);
  } catch (err) {
    next(err);
  }
});

documentsRouter.post(
  "/",
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) return handleUploadError(err, req, res, next);
      next();
    });
  },
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "File required" });
      }

      const propertyId = z.string().min(1).safeParse(req.body.propertyId);
      if (!propertyId.success) {
        await fs.unlink(req.file.path).catch(() => {});
        return res.status(400).json({ error: "Invalid request" });
      }

      const category = categorySchema.safeParse(req.body.category ?? "OTHER");
      if (!category.success) {
        await fs.unlink(req.file.path).catch(() => {});
        return res.status(400).json({ error: "Invalid request" });
      }

      const property = await prisma.property.findFirst({
        where: { id: propertyId.data, deletedAt: null },
      });
      if (!property) {
        await fs.unlink(req.file.path).catch(() => {});
        return res.status(404).json({ error: "Not found" });
      }

      const root = getUploadRoot();
      const relativePath = path.relative(root, req.file.path).split(path.sep).join("/");

      const doc = await prisma.document.create({
        data: {
          propertyId: propertyId.data,
          originalName: req.file.originalname,
          storagePath: relativePath,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          category: category.data,
          uploadedById: req.user!.id,
        },
      });
      res.status(201).json(doc);
    } catch (err) {
      if (req.file?.path) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      next(err);
    }
  }
);

documentsRouter.get("/:id/file", async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) {
      return res.status(404).json({ error: "Not found" });
    }
    const filePath = path.join(getUploadRoot(), doc.storagePath);
    res.setHeader("Content-Type", doc.mimeType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(doc.originalName)}"`
    );
    res.sendFile(path.resolve(filePath), (err) => {
      if (err && !res.headersSent) {
        next(err);
      }
    });
  } catch (err) {
    next(err);
  }
});

documentsRouter.delete("/:id", async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) {
      return res.status(404).json({ error: "Not found" });
    }

    const filePath = path.join(getUploadRoot(), doc.storagePath);
    await prisma.document.delete({ where: { id: doc.id } });
    await fs.unlink(filePath).catch(() => {});

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});