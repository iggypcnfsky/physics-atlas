import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Atlas Fizyki",
    short_name: "Atlas Fizyki",
    description:
      "Interaktywna mapa wzorów fizycznych z symulacjami, wizualizacjami i modelowaniem zadań AI.",
    start_url: "/",
    display: "standalone",
    background_color: "#ECECEB",
    theme_color: "#ECECEB",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
