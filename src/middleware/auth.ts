import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../env.js";

export type AdminToken = { sub: string; email: string };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      admin?: AdminToken;
    }
  }
}

export const signToken = (payload: AdminToken) => jwt.sign(payload, env.JWT_SECRET, { expiresIn: "7d" });

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Not signed in" });
  try {
    req.admin = jwt.verify(token, env.JWT_SECRET) as AdminToken;
    next();
  } catch {
    res.status(401).json({ error: "Session expired, please sign in again" });
  }
}