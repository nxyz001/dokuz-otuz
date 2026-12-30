import type { MetadataRoute } from "next";

/** Telefonda "Ana Ekrana Ekle" ile uygulama gibi açılması için. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dokuz Otuz", short_name: "Dokuz Otuz", description: "NAS100 ve NQ için analiz ve eğitim sitesi.", lang: "tr", id: "/", start_url: "/", scope: "/", display: "standalone",
    background_color: "#15181d", theme_color: "#15181d",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
