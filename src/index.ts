import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./env.js";
import { connectWithRetry, prisma } from "./lib/prisma.js";
import { requireAdmin } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { authRouter } from "./routes/auth.js";
import { uploadsRouter } from "./routes/uploads.js";
import { adminGalleryRouter } from "./routes/adminGallery.js";
import { publicGalleryRouter } from "./routes/publicGallery.js";

const app = express();

app.set("trust proxy", 1); // correct client IPs behind a host's proxy (for the login rate limit)
app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
  })
);
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

app.use("/api/auth", authRouter);
app.use("/api/gallery", publicGalleryRouter);
app.use("/api/admin/uploads", requireAdmin, uploadsRouter);
app.use("/api/admin/gallery", requireAdmin, adminGalleryRouter);

app.use(notFound);
app.use(errorHandler);

try {
  await connectWithRetry();
} catch (e) {
  console.error("✖ Could not connect to the database. Check DATABASE_URL and that the Neon project is active.");
  console.error(e);
  process.exit(1);
}

app.listen(env.PORT, () => console.log(`✔ API running on http://localhost:${env.PORT}`));