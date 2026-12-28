import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { CATEGORIES, toPublic } from "../lib/gallery.js";

export const publicGalleryRouter = Router();

/** GET /api/gallery?category=cleaning&featured=1&limit=12 — published items only */
publicGalleryRouter.get("/", async (req, res) => {
  const q = z
    .object({
      category: z.enum(CATEGORIES).optional(),
      featured: z.enum(["1", "true"]).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(60),
    })
    .parse(req.query);

  const items = await prisma.galleryItem.findMany({
    where: { published: true, ...(q.category && { category: q.category }), ...(q.featured && { featured: true }) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: q.limit,
  });
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json({ items: items.map(toPublic) });
});