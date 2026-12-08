import type { ActionFunctionArgs } from "react-router";
import { z } from "zod";
import {
  equalTrackingValue,
  getOutreachTrackingConfig,
  outreachPixelId,
  outreachTrackingStore,
  trackingPixelUrl,
} from "../lib/outreach-open-tracking.server";

const id = z.string().regex(outreachPixelId);
const operation = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("register"), id }).strict(),
  z
    .object({
      operation: z.literal("status"),
      ids: z.array(id).min(1).max(100),
    })
    .strict(),
]);

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function action({ request }: Pick<ActionFunctionArgs, "request">) {
  const config = getOutreachTrackingConfig();
  if (
    !config ||
    !equalTrackingValue(
      request.headers.get("Authorization") ?? "",
      `Bearer ${config.key}`,
    )
  ) {
    return json({ error: "Not found" }, 404);
  }
  if (request.method !== "POST")
    return json({ error: "Method not allowed" }, 405);

  const parsed = operation.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);

  const store = outreachTrackingStore(config.databaseUrl);
  const input = parsed.data;
  if (input.operation === "status")
    return json({ pixels: await store.getStatus(input.ids) });

  await store.register(input.id);
  return json({ url: trackingPixelUrl(input.id, config.key, config.appUrl) });
}
