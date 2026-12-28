import type { GalleryItem } from "@prisma/client";
import { z } from "zod";
import { publicUrl } from "./r2.js";

export const CATEGORIES = ["cleaning", "technical", "shifting", "pest", "build", "rental", "events"] as const;

const key = z.string().trim().regex(/^gallery\/[\w\-./]+$/, "Invalid photo key");

export const itemCreate = z.object({
  category: z.enum(CATEGORIES),
  serviceId: z.string().trim().max(40).optional().nullable(),
  titleEn: z.string().trim().min(2).max(120),
  titleTa: z.string().trim().max(160).optional().nullable(),
  location: z.string().trim().max(60).optional().nullable(),
  beforeKey: key,
  afterKey: key,
  published: z.boolean().optional(),
  featured: z.boolean().optional(),
});
export const itemUpdate = itemCreate.partial();

/** What we send to the apps: keys turned into public photo URLs */
export const toPublic = (it: GalleryItem) => ({
  id: it.id,
  category: it.category,
  serviceId: it.serviceId,
  titleEn: it.titleEn,
  titleTa: it.titleTa,
  location: it.location,
  beforeUrl: publicUrl(it.beforeKey),
  afterUrl: publicUrl(it.afterKey),
  featured: it.featured,
  sortOrder: it.sortOrder,
  createdAt: it.createdAt,
});

export const toAdmin = (it: GalleryItem) => ({ ...toPublic(it), beforeKey: it.beforeKey, afterKey: it.afterKey, published: it.published, updatedAt: it.updatedAt });