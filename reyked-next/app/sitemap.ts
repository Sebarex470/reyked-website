import type { MetadataRoute } from "next";
import { CATS_ACTIVAS, P } from "@/data/productos";
import { COOKIES_PATH, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const fijas = ["", "/tienda", "/nosotros", "/envios", "/cambios", "/contacto", TERMS_PATH, PRIVACY_PATH, COOKIES_PATH];
  return [
    ...fijas.map((r) => ({ url: SITE_URL + r, changeFrequency: "weekly" as const, priority: r === "" ? 1 : 0.7 })),
    ...CATS_ACTIVAS.map((c) => ({ url: `${SITE_URL}/tienda/${c.k}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...P.map((p) => ({ url: `${SITE_URL}/producto/${p.id}`, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
