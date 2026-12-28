import { Router } from "express";
import { z } from "zod";
import { IMAGE_TYPES, MAX_UPLOAD_BYTES, presignUpload, type ImageType } from "../lib/r2.js";

export const uploadsRouter = Router();

uploadsRouter.post("/presign", async (req, res) => {
  const body = z
    .object({
      kind: z.enum(["before", "after"]),
      contentType: z.enum(Object.keys(IMAGE_TYPES) as [ImageType, ...ImageType[]]),
      size: z.number().int().positive().max(MAX_UPLOAD_BYTES, "Photo must be under 10 MB"),
    })
    .parse(req.body);

  res.json(await presignUpload(body.kind, body.contentType, body.size));
});