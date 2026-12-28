import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

/** Neon sleeps when idle — wake it before the API starts taking requests */
export async function connectWithRetry(tries = 5) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      console.log("✔ Database connected");
      return;
    } catch (e) {
      if (attempt === tries) throw e;
      console.warn(`… database not reachable yet, retrying (${attempt}/${tries})`);
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}
