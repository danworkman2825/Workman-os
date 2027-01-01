import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { isSlug } from "@/lib/own-app";

const SIZES = [180, 192, 512];

// Font: Montserrat 900 italic, SIL Open Font License.
/** The app icon with their name on it: volt on black, in the same lettering as the family icon. */
export async function GET(req: Request, { params }: RouteContext<"/my/[slug]/icon">) {
  const { slug } = await params;
  const size = Number(new URL(req.url).searchParams.get("size") ?? 180);
  if (!isSlug(slug) || !SIZES.includes(size)) return new Response("Not found", { status: 404 });
  const font = await readFile(join(process.cwd(), "src/assets/montserrat-900-italic.woff"));
  // Three letters fill about two thirds of the tile; longer names shrink to fit.
  const fontSize = size * Math.min(0.36, 1.06 / slug.length);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#111214", color: "#D4FF3A", fontFamily: "Montserrat", fontSize, letterSpacing: "-0.02em" }}>
        {slug.toUpperCase()}
      </div>
    ),
    { width: size, height: size, fonts: [{ name: "Montserrat", data: font, weight: 900, style: "italic" }], headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
