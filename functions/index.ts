import { createDatabaseClient, createSiteContext, errorResponse } from "./_qoder/backend.mjs";
import { createPlatformStore } from "./store-platform.ts";
import { createApp, getEnv } from "./app.ts";

const store = createPlatformStore(createDatabaseClient());

const handle = createApp({ store, getEnv });

Deno.serve(async (request: Request) => {
  let context: { request: Request; requestId?: string } | undefined;
  try {
    context = createSiteContext(request, { forwardApplicationCredentials: true });
    return await handle(context.request, context);
  } catch (error) {
    return errorResponse(error, context?.requestId);
  }
});
