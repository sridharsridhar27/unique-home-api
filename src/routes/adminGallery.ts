import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../lib/http.js";
import { deleteObjects } from "../lib/r2.js";
import { itemCreate, itemUpdate, toAdmin } from "../lib/gallery.js";

export const adminGalleryRouter = Router();

adminGalleryRouter.get("/", async (_req, res) => {
  const items = await prisma.galleryItem.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] });
  res.json({ items: items.map(toAdmin) });
});

adminGalleryRouter.post("/", async (req, res) => {
  const data = itemCreate.parse(req.body);
  // new items go to the top
  const first = await prisma.galleryItem.findFirst({ orderBy: { sortOrder: "asc" }, select: { sortOrder: true } });
  const item = await prisma.galleryItem.create({ data: { ...data, sortOrder: (first?.sortOrder ?? 1) - 1 } });
  res.status(201).json({ item: toAdmin(item) });
});

// keep this above "/:id" so "reorder" isn't read as an id
adminGalleryRouter.put("/reorder", async (req, res) => {
  const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(req.body);
  await prisma.$transaction(ids.map((id, i) => prisma.galleryItem.update({ where: { id }, data: { sortOrder: i } })));
  res.json({ ok: true });
});

adminGalleryRouter.patch("/:id", async (req, res) => {
  const data = itemUpdate.parse(req.body);
  const old = await prisma.galleryItem.findUnique({ where: { id: req.params.id } });
  if (!old) throw new HttpError(404, "Gallery item not found");

  const item = await prisma.galleryItem.update({ where: { id: old.id }, data });
  // photos that were replaced are removed from R2
  const replaced = [data.beforeKey && data.beforeKey !== old.beforeKey ? old.beforeKey : "", data.afterKey && data.afterKey !== old.afterKey ? old.afterKey : ""];
  await deleteObjects(replaced).catch((e) => console.error("R2 cleanup failed", e));
  res.json({ item: toAdmin(item) });
});

adminGalleryRouter.delete("/:id", async (req, res) => {
  const old = await prisma.galleryItem.findUnique({ where: { id: req.params.id } });
  if (!old) throw new HttpError(404, "Gallery item not found");
  await prisma.galleryItem.delete({ where: { id: old.id } });
  await deleteObjects([old.beforeKey, old.afterKey]).catch((e) => console.error("R2 cleanup failed", e));
  res.json({ ok: true });
});