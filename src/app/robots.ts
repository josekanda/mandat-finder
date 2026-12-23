import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://immosignaux.ca";

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/prospects", "/zones", "/resubscribe", "/auth/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
