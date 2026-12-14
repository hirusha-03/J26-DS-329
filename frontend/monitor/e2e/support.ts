import type { Page } from "@playwright/test";

// Test-only Supabase stand-in. The app code is untouched: we seed the session that
// supabase-js reads from localStorage and answer its REST calls from here.
export const SUPABASE_URL = "http://127.0.0.1:54321";
const STORAGE_KEY = "sb-127-auth-token"; // sb-<first host label>-auth-token
export const TEST_EMAIL = "supervisor@test.local";

type Rows = Record<string, unknown[]>;

export async function seedSession(page: Page) {
  const now = Math.floor(Date.now() / 1000);
  const session = {
    access_token: "test-access-token",
    token_type: "bearer",
    expires_in: 86400,
    expires_at: now + 86400,
    refresh_token: "test-refresh-token",
    user: {
      id: "00000000-0000-0000-0000-000000000001",
      aud: "authenticated",
      role: "authenticated",
      email: TEST_EMAIL,
      app_metadata: { provider: "email" },
      user_metadata: {},
      created_at: "2026-01-01T00:00:00Z",
    },
  };
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [STORAGE_KEY, JSON.stringify(session)] as const,
  );
}

export async function mockSupabase(page: Page, opts: { allowlisted?: boolean; rows?: Rows; role?: string } = {}) {
  const allowlisted = opts.allowlisted ?? true;
  const role = opts.role ?? "supervisor";
  const rows = opts.rows ?? {};

  await page.route(`${SUPABASE_URL}/rest/v1/**`, (route) => {
    const req = route.request();
    const table = new URL(req.url()).pathname.split("/").pop() ?? "";
    const headers = { "content-range": "*/0", "access-control-expose-headers": "content-range" };

    if (table === "supervisor_accounts") {
      const row = { email: TEST_EMAIL, full_name: "Test Supervisor", role, is_active: true };
      return route.fulfill({ json: allowlisted ? [row] : [], headers });
    }
    if (req.method() !== "GET" && req.method() !== "HEAD") {
      return route.fulfill({ status: 201, json: [], headers });
    }
    const data = rows[table] ?? [];
    const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    return route.fulfill({ json: single ? (data[0] ?? null) : data, headers });
  });
  await page.route(`${SUPABASE_URL}/auth/v1/**`, (route) => route.fulfill({ json: {} }));
  await page.route(`${SUPABASE_URL}/storage/v1/**`, (route) => route.fulfill({ json: [] }));
  await page.route("https://api.open-meteo.com/**", (route) => route.abort());
}

/**
 * Signed in, allowlisted user. `mode` pre-sets the app mode on this device (default "field",
 * so existing tests keep the field shell); pass null to let the role decide.
 */
export async function signedIn(page: Page, rows?: Rows, opts: { role?: string; mode?: "field" | "analyst" | null } = {}) {
  await mockSupabase(page, { rows, role: opts.role });
  await seedSession(page);
  const mode = opts.mode === undefined ? "field" : opts.mode;
  await page.addInitScript((m) => {
    if (!m) return; // let the role decide, including the first-visit landing redirect
    if (!window.localStorage.getItem("vm_mode")) window.localStorage.setItem("vm_mode", m);
    window.sessionStorage.setItem("vm_landed", "1");
  }, mode);
}
