import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Workman OS",
    short_name: "Workman",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f3f5",
    theme_color: "#f2f3f5",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
