import type { LoaderFunctionArgs } from "react-router";
import {
  getOutreachTrackingConfig,
  outreachTrackingStore,
  verifyTrackingPixel,
} from "../lib/outreach-open-tracking.server";

const pixel = Uint8Array.from(
  Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64",
  ),
);

export async function loader({
  request,
  params,
}: Pick<LoaderFunctionArgs, "request" | "params">) {
  const config = getOutreachTrackingConfig();
  if (config && request.method === "GET") {
    const id = verifyTrackingPixel(params.pixel, config.key);
    if (id) {
      try {
        await outreachTrackingStore(config.databaseUrl).recordFetch(id);
      } catch {
        console.error("outreach_tracking.fetch_failed");
      }
    }
  }

  return new Response(request.method === "HEAD" ? null : pixel, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Content-Type": "image/gif",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
