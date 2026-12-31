import type { MetadataRoute } from "next";
import { familyMode } from "@/lib/family";

// A family-only site asks every search engine to stay away; a public one allows indexing.
export default function robots(): MetadataRoute.Robots {
  return familyMode() ? { rules: { userAgent: "*", disallow: "/" } } : { rules: { userAgent: "*", allow: "/" } };
}
