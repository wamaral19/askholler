import { industries } from "../components/marketing-industries";

export const MARKETING_ORIGIN = "https://withholler.com";

const STATIC_MARKETING_PATHS = [
  "/",
  "/ad-content",
  "/contact",
  "/for",
  "/how-it-works",
  "/pricing",
  "/privacy",
  "/research",
  "/sample-report",
  "/use-cases",
  "/what-we-believe",
] as const;

export const MARKETING_PATHS = [
  ...STATIC_MARKETING_PATHS,
  ...industries.map((industry) => `/for/${industry.slug}`),
];

export function marketingUrl(path: string): string {
  return new URL(path, MARKETING_ORIGIN).toString();
}

const CONSUMER_BRAND_AUDIENCE = {
  "@type": "BusinessAudience",
  audienceType:
    "Consumer brands: ecommerce, apps, wellness and beauty, apparel, supplements, and food and beverage",
};

export const MARKETING_STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${MARKETING_ORIGIN}/#organization`,
      name: "Holler",
      url: `${MARKETING_ORIGIN}/`,
      description:
        "Holler runs human customer conversations for consumer brands. It finds the customers behind a change in a brand's data, calls them the moment they act, and turns what they say into research and ad content.",
      slogan: "Holler at your customers.",
      logo: {
        "@type": "ImageObject",
        url: `${MARKETING_ORIGIN}/brand/holler-logo-primary.png`,
      },
      email: "mailto:wyatt@withholler.com",
      founder: {
        "@type": "Person",
        name: "Wyatt Amaral",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${MARKETING_ORIGIN}/#website`,
      name: "Holler",
      url: `${MARKETING_ORIGIN}/`,
      publisher: {
        "@id": `${MARKETING_ORIGIN}/#organization`,
      },
    },
    {
      "@type": "Service",
      "@id": `${MARKETING_ORIGIN}/#customer-research-service`,
      name: "Customer research through human conversations",
      description:
        "Holler analyzes a consumer brand's data to find the customers behind a change, automatically qualifies them at the moment they act, and has a trained human researcher call them. Findings arrive as an evidence-backed report and a searchable, tagged research library.",
      serviceType: "Customer research",
      url: `${MARKETING_ORIGIN}/research`,
      provider: {
        "@id": `${MARKETING_ORIGIN}/#organization`,
      },
      audience: CONSUMER_BRAND_AUDIENCE,
    },
    {
      "@type": "Service",
      "@id": `${MARKETING_ORIGIN}/#ad-content-service`,
      name: "Customer testimonial ad content",
      description:
        "Unscripted testimonials cut from real customer research conversations into vertical video for paid social.",
      serviceType: "Testimonial ad content",
      url: `${MARKETING_ORIGIN}/ad-content`,
      provider: {
        "@id": `${MARKETING_ORIGIN}/#organization`,
      },
      audience: CONSUMER_BRAND_AUDIENCE,
    },
  ],
};

export function marketingSitemap(): string {
  const urls = MARKETING_PATHS.map(
    (path) => `  <url><loc>${marketingUrl(path)}</loc></url>`,
  ).join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    "",
  ].join("\n");
}

const LLMS_PAGES: ReadonlyArray<{
  section: "Product" | "Company" | "Optional";
  path: string;
  title: string;
  description: string;
}> = [
  {
    section: "Product",
    path: "/how-it-works",
    title: "How it works",
    description:
      "How Holler turns a research question into human customer conversations, analysis, and an evidence-backed report.",
  },
  {
    section: "Product",
    path: "/research",
    title: "Customer research",
    description:
      "Research directed by the brand's questions, with every conversation tagged and queryable.",
  },
  {
    section: "Product",
    path: "/ad-content",
    title: "Ad content",
    description:
      "Real customer conversations edited into vertical testimonials for paid social.",
  },
  {
    section: "Product",
    path: "/sample-report",
    title: "Sample report",
    description:
      "An interactive, synthetic research workspace showing the insights, patterns, nuggets, and conversations a brand receives.",
  },
  {
    section: "Product",
    path: "/use-cases",
    title: "Use cases",
    description:
      "Questions brands answer with Holler: attribution, creative resonance, retention and churn, customer segments, and product experience.",
  },
  {
    section: "Product",
    path: "/pricing",
    title: "Pricing",
    description:
      "Monthly research subscriptions, standalone Research Runs, and performance-priced ad content.",
  },
  {
    section: "Company",
    path: "/what-we-believe",
    title: "What we believe",
    description:
      "Principles behind human-led research: humans want to talk to humans, context is everything, conversations beat surveys.",
  },
  {
    section: "Company",
    path: "/contact",
    title: "Contact",
    description: "Get in touch with Holler founder Wyatt Amaral.",
  },
  {
    section: "Optional",
    path: "/privacy",
    title: "Privacy policy",
    description:
      "How Holler collects, uses, and protects personal information, including during research calls.",
  },
];

/** The /llms.txt summary (https://llmstxt.org) for AI assistants and crawlers. */
export function marketingLlmsTxt(): string {
  const link = (path: string, title: string, description: string) =>
    `- [${title}](${marketingUrl(path)}): ${description}`;
  const section = (name: string) =>
    LLMS_PAGES.filter((page) => page.section === name).map((page) =>
      link(page.path, page.title, page.description),
    );

  return [
    "# Holler",
    "",
    "> Holler runs human customer conversations for consumer brands. When a brand's numbers move, Holler analyzes its data to find the customers behind the change, automatically qualifies them the moment they act (a purchase, a delivery, a cancellation, a trial ending), and has a trained human researcher call them within seconds. Brands get the why, an evidence-backed report, a searchable research library, and real customer ad content.",
    "",
    "Every conversation is a real person talking with a real customer, not a survey. Holler works with ecommerce, apps, wellness and beauty, apparel, supplements, and food and beverage brands.",
    "",
    "## Product",
    "",
    ...section("Product"),
    "",
    "## Who it's for",
    "",
    link(
      "/for",
      "Who Holler is for",
      "Overview of the industries Holler serves.",
    ),
    ...industries.map((industry) =>
      link(
        `/for/${industry.slug}`,
        `Holler for ${industry.name}`,
        industry.summary,
      ),
    ),
    "",
    "## Company",
    "",
    link(
      "/",
      "Home",
      "Customer conversations for consumer brands: get the answers and capture your next great ad.",
    ),
    ...section("Company"),
    "",
    "## Optional",
    "",
    ...section("Optional"),
    link("/sitemap.xml", "Sitemap", "Every public page on withholler.com."),
    "",
  ].join("\n");
}
