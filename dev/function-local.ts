import { adminIds, createApp, getEnv } from "../functions/app.ts";
import { createLocalStore, localStorePath, seedLocalAccounts } from "../functions/store-local.ts";

// Local-only defaults: the mock provider lets you exercise generation without real keys.
// Any real LLM_API_KEY / IMAGE_API_KEY in the environment takes precedence.
if (!Deno.env.get("LLM_API_KEY")) {
  Deno.env.set("LLM_API_KEY", "local-mock");
  Deno.env.set("LLM_BASE_URL", Deno.env.get("LLM_BASE_URL") ?? "http://127.0.0.1:8100");
  Deno.env.set("LLM_MODEL", Deno.env.get("LLM_MODEL") ?? "mock");
}
if (!Deno.env.get("IMAGE_API_KEY")) {
  Deno.env.set("IMAGE_API_KEY", "local-mock");
  Deno.env.set("IMAGE_BASE_URL", Deno.env.get("IMAGE_BASE_URL") ?? "http://127.0.0.1:8100");
  Deno.env.set("IMAGE_MODEL", Deno.env.get("IMAGE_MODEL") ?? "mock");
}
if (!Deno.env.get("MENG_ADMIN_IDS")) Deno.env.set("MENG_ADMIN_IDS", "local-admin");
// Local-only: lets the personal-key path run against dev/mock-provider.mjs.
if (!Deno.env.get("MENG_KEY_SECRET")) Deno.env.set("MENG_KEY_SECRET", "local-dev-key-secret-do-not-deploy");
if (!Deno.env.get("MENG_LOCAL_PROVIDER")) Deno.env.set("MENG_LOCAL_PROVIDER", "1");

const store = createLocalStore(getEnv);
await seedLocalAccounts(store, getEnv);

const app = createApp({ store, getEnv });

console.log(`meng local function on http://127.0.0.1:8000`);
console.log(`store: ${localStorePath(getEnv)}`);
console.log(`admins: ${adminIds(getEnv).join(",") || "(none)"}`);

Deno.serve({ hostname: "127.0.0.1", port: 8000 }, (request) => app(request, { request }));
