import type { LoaderFunctionArgs } from "react-router";
import { MARKETING_ORIGIN } from "../lib/marketing-seo";

// AI search, assistant, and training crawlers we want reading the marketing
// site. `User-agent: *` already allows them; naming them makes the intent
// explicit and survives any future `*` restriction.
export const AI_CRAWLERS = [
  // OpenAI
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  // Anthropic
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  // Perplexity
  "PerplexityBot",
  "Perplexity-User",
  // Google (Gemini / AI Overviews) and Apple (Apple Intelligence)
  "Google-Extended",
  "Applebot",
  "Applebot-Extended",
  // Microsoft (Copilot), Meta, Amazon, DuckDuckGo, Mistral, Cohere
  "bingbot",
  "meta-externalagent",
  "Amazonbot",
  "DuckAssistBot",
  "MistralAI-User",
  "cohere-ai",
  // Common Crawl feeds many model training sets
  "CCBot",
] as const;

const ALLOW_MARKETING_CRAWLERS = `${AI_CRAWLERS.map(
  (agent) => `User-agent: ${agent}`,
).join("\n")}
Allow: /

User-agent: *
Allow: /

Sitemap: ${MARKETING_ORIGIN}/sitemap.xml
`;

const DISALLOW_APP_CRAWLERS = `User-agent: *
Disallow: /
`;

export function loader({ request }: LoaderFunctionArgs) {
  const requestUrl = new URL(request.url);
  const marketingHostname = new URL(
    process.env.HOLLER_MARKETING_URL ?? MARKETING_ORIGIN,
  ).hostname;
  const isMarketingHost =
    requestUrl.hostname === marketingHostname ||
    requestUrl.hostname === `www.${marketingHostname}` ||
    requestUrl.hostname === "localhost" ||
    requestUrl.hostname === "127.0.0.1";

  return new Response(
    isMarketingHost ? ALLOW_MARKETING_CRAWLERS : DISALLOW_APP_CRAWLERS,
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
        "Content-Type": "text/plain; charset=utf-8",
      },
    },
  );
}
