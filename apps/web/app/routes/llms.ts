import { marketingLlmsTxt } from "../lib/marketing-seo";

export function loader() {
  return new Response(marketingLlmsTxt(), {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
