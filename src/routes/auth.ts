import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../lib/http.js";
import { requireAdmin, signToken } from "../middleware/auth.js";

export const authRouter = Router();

const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts, try again in 15 minutes" } });

authRouter.post("/login", loginLimit, async (req, res) => {
  const { email, password } = z
    .object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) })
    .parse(req.body);

  const admin = await prisma.admin.findUnique({ where: { email } });
  const ok = admin && (await bcrypt.compare(password, admin.passwordHash));
  if (!admin || !ok) throw new HttpError(401, "Wrong email or password");

  res.json({ token: signToken({ sub: admin.id, email: admin.email }), admin: { id: admin.id, email: admin.email, name: admin.name } });
});

authRouter.get("/me", requireAdmin, async (req, res) => {
  const admin = await prisma.admin.findUnique({ where: { id: req.admin!.sub }, select: { id: true, email: true, name: true } });
  if (!admin) throw new HttpError(401, "Account not found");
  res.json({ admin });
});