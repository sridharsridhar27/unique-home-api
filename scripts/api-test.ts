/**
 * End-to-end check of the Unique Home Service API.
 * Run:  $env:TEST_PASSWORD="your-admin-password"; npm run test:api
 * Optional: $env:TEST_API="http://localhost:4000"  $env:TEST_ORIGIN="http://localhost:3001"
 */
import "dotenv/config";

const API = (process.env.TEST_API ?? "http://localhost:4000").replace(/\/+$/, "");
const ORIGIN = process.env.TEST_ORIGIN ?? "http://localhost:3001";
const EMAIL = process.env.TEST_EMAIL ?? process.env.ADMIN_EMAIL ?? "adminuniquehomeservice@gmail.com";
const PASSWORD = process.env.TEST_PASSWORD ?? "";

// a real 1×1 PNG (68 bytes) so no photo file is needed
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqOf/DwADgQGAgUvmVQAAAABJRU5ErkJggg==",
  "base64"
);

let passed = 0;
let failed = 0;
const ok = (name: string, info = "") => (passed++, console.log(`  ✔ ${name}${info ? `  — ${info}` : ""}`));
const bad = (name: string, info = "") => (failed++, console.log(`  ✖ ${name}${info ? `  — ${info}` : ""}`));

async function call(path: string, init: RequestInit & { token?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(init.headers as Record<string, string>) };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(`${API}${path}`, { ...init, headers });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: res.status, body };
}

async function step<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    bad(name, e instanceof Error ? e.message : String(e));
    return undefined;
  }
}

async function main() {
  console.log(`\nTesting ${API}  (admin origin ${ORIGIN})\n`);
  if (!PASSWORD) {
    console.log('✖ Set the password first:  $env:TEST_PASSWORD="your-admin-password"');
    process.exit(1);
  }

  // ── 1. Server + database ──
  console.log("1. Server & database");
  await step("health", async () => {
    const r = await call("/api/health");
    r.status === 200 && r.body?.ok ? ok("health", "API and Neon DB reachable") : bad("health", `${r.status} ${JSON.stringify(r.body)}`);
  });

  // ── 2. Auth ──
  console.log("\n2. Login");
  await step("wrong password is rejected", async () => {
    const r = await call("/api/auth/login", { method: "POST", body: JSON.stringify({ email: EMAIL, password: "definitely-wrong" }) });
    r.status === 401 ? ok("wrong password is rejected", "401") : bad("wrong password is rejected", `got ${r.status}`);
  });
  const token = await step("login", async () => {
    const r = await call("/api/auth/login", { method: "POST", body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
    if (r.status !== 200 || !r.body?.token) throw new Error(`${r.status} ${JSON.stringify(r.body)}`);
    ok("login", r.body.admin.email);
    return r.body.token as string;
  });
  if (!token) return finish();

  await step("me", async () => {
    const r = await call("/api/auth/me", { token });
    r.status === 200 ? ok("me", r.body.admin.email) : bad("me", `${r.status}`);
  });
  await step("admin routes need login", async () => {
    const r = await call("/api/admin/gallery");
    r.status === 401 ? ok("admin routes need login", "401 without token") : bad("admin routes need login", `got ${r.status}`);
  });

  // ── 3. Uploads to R2 ──
  console.log("\n3. Photo upload to R2");
  const presign = async (kind: "before" | "after") => {
    const r = await call("/api/admin/uploads/presign", {
      method: "POST",
      token,
      body: JSON.stringify({ kind, contentType: "image/png", size: PNG.length }),
    });
    if (r.status !== 200) throw new Error(`${r.status} ${JSON.stringify(r.body)}`);
    return r.body as { key: string; uploadUrl: string; publicUrl: string };
  };

  const before = await step("upload link (before)", async () => {
    const p = await presign("before");
    ok("upload link (before)", p.key);
    return p;
  });
  const after = await step("upload link (after)", async () => {
    const p = await presign("after");
    ok("upload link (after)", p.key);
    return p;
  });
  if (!before || !after) return finish();

  await step("R2 CORS allows the admin panel", async () => {
    const res = await fetch(before.uploadUrl, {
      method: "OPTIONS",
      headers: { Origin: ORIGIN, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type" },
    });
    const allow = res.headers.get("access-control-allow-origin");
    allow === ORIGIN || allow === "*"
      ? ok("R2 CORS allows the admin panel", `allow-origin: ${allow}`)
      : bad("R2 CORS allows the admin panel", `status ${res.status}, allow-origin: ${allow ?? "missing"} — check the bucket's CORS policy`);
  });

  for (const [name, p] of [["before", before], ["after", after]] as const) {
    await step(`upload ${name} photo`, async () => {
      const res = await fetch(p.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/png" }, body: PNG });
      res.ok ? ok(`upload ${name} photo`, `${res.status}`) : bad(`upload ${name} photo`, `${res.status} ${await res.text()}`);
    });
  }

  await step("photo is public", async () => {
    const res = await fetch(before.publicUrl);
    res.ok ? ok("photo is public", before.publicUrl) : bad("photo is public", `${res.status} — check R2 public access / R2_PUBLIC_URL`);
  });

  await step("oversized photo is refused", async () => {
    const r = await call("/api/admin/uploads/presign", {
      method: "POST",
      token,
      body: JSON.stringify({ kind: "before", contentType: "image/png", size: 50 * 1024 * 1024 }),
    });
    r.status === 400 ? ok("oversized photo is refused", "400") : bad("oversized photo is refused", `got ${r.status}`);
  });

  // ── 4. Gallery admin ──
  console.log("\n4. Gallery (admin)");
  await step("invalid item is refused", async () => {
    const r = await call("/api/admin/gallery", { method: "POST", token, body: JSON.stringify({ category: "nope" }) });
    r.status === 400 ? ok("invalid item is refused", "400") : bad("invalid item is refused", `got ${r.status}`);
  });

  const item = await step("create item", async () => {
    const r = await call("/api/admin/gallery", {
      method: "POST",
      token,
      body: JSON.stringify({
        category: "cleaning",
        serviceId: "bathroom",
        titleEn: "API TEST — bathroom deep clean",
        titleTa: "சோதனை",
        location: "Tirupattur",
        beforeKey: before.key,
        afterKey: after.key,
      }),
    });
    if (r.status !== 201) throw new Error(`${r.status} ${JSON.stringify(r.body)}`);
    ok("create item", `${r.body.item.id} (draft)`);
    return r.body.item as { id: string };
  });
  if (!item) return finish();

  await step("draft is hidden from the public", async () => {
    const r = await call("/api/gallery?limit=100");
    const seen = (r.body.items as { id: string }[]).some((i) => i.id === item.id);
    !seen ? ok("draft is hidden from the public") : bad("draft is hidden from the public", "draft was visible");
  });

  await step("publish + feature", async () => {
    const r = await call(`/api/admin/gallery/${item.id}`, { method: "PATCH", token, body: JSON.stringify({ published: true, featured: true }) });
    r.status === 200 && r.body.item.published ? ok("publish + feature") : bad("publish + feature", `${r.status}`);
  });

  await step("admin list", async () => {
    const r = await call("/api/admin/gallery", { token });
    r.status === 200 ? ok("admin list", `${r.body.items.length} item(s)`) : bad("admin list", `${r.status}`);
  });

  await step("reorder", async () => {
    const list = await call("/api/admin/gallery", { token });
    const ids = (list.body.items as { id: string }[]).map((i) => i.id);
    const r = await call("/api/admin/gallery/reorder", { method: "PUT", token, body: JSON.stringify({ ids }) });
    r.status === 200 ? ok("reorder", `${ids.length} item(s)`) : bad("reorder", `${r.status}`);
  });

  // ── 5. Public gallery ──
  console.log("\n5. Gallery (public site)");
  await step("public list shows it", async () => {
    const r = await call("/api/gallery?category=cleaning");
    const it = (r.body.items as { id: string; beforeUrl: string; afterUrl: string }[]).find((i) => i.id === item.id);
    it ? ok("public list shows it", it.afterUrl) : bad("public list shows it", "not found");
  });
  await step("featured filter", async () => {
    const r = await call("/api/gallery?featured=1");
    (r.body.items as { id: string }[]).some((i) => i.id === item.id) ? ok("featured filter") : bad("featured filter", "not found");
  });

  // ── 6. Clean up ──
  console.log("\n6. Clean up");
  await step("delete item", async () => {
    const r = await call(`/api/admin/gallery/${item.id}`, { method: "DELETE", token });
    r.status === 200 ? ok("delete item") : bad("delete item", `${r.status}`);
  });
  await step("photos removed from R2", async () => {
    await new Promise((res) => setTimeout(res, 1500));
    const res = await fetch(before.publicUrl, { cache: "no-store" });
    res.status === 404
      ? ok("photos removed from R2")
      : bad("photos removed from R2", `still ${res.status} (can be a few minutes of public-URL caching — re-check later)`);
  });

  finish();
}

function finish() {
  console.log(`\n${failed ? "✖" : "✔"} ${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});