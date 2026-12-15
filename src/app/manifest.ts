import type { MetadataRoute } from "next"
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "מצפן | שגרת הקורס",
    short_name: "מצפן",
    lang: "he",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f7f6",
    theme_color: "#123d40",
    icons: [192, 512].map((n) => ({ src: "/" + n + ".png", sizes: n + "x" + n, type: "image/png" })),
  }
}
