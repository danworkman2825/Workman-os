import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { isSlug } from "@/lib/own-app";

const SIZES = [180, 192, 512];

// Font: Montserrat 900 italic, SIL Open Font License.
/** The family's trail badge with their name on it: paper tile, pine circle, volt ring. */
export async function GET(req: Request, { params }: RouteContext<"/my/[slug]/icon">) {
  const { slug } = await params;
  const size = Number(new URL(req.url).searchParams.get("size") ?? 180);
  if (!isSlug(slug) || !SIZES.includes(size)) return new Response("Not found", { status: 404 });
  const font = await readFile(join(process.cwd(), "src/assets/montserrat-900-italic.woff"));
  // Three letters fill most of the circle; longer names shrink to fit.
  const fontSize = size * Math.min(0.215, 0.66 / slug.length);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f3f5f2", color: "#f9faf6", fontFamily: "Montserrat", fontSize, letterSpacing: "-0.03em" }}>
        <svg width={size} height={size} viewBox="0 0 1024 1024" style={{ position: "absolute", top: 0, left: 0 }}>
          <circle cx="512" cy="512" r="380" fill="#112524" />
          <circle cx="512" cy="512" r="330" fill="none" stroke="#D4FF3A" strokeWidth="18" strokeDasharray="1300 774" transform="rotate(-90 512 512)" strokeLinecap="round" />
        </svg>
        {slug.toUpperCase()}
      </div>
    ),
    { width: size, height: size, fonts: [{ name: "Montserrat", data: font, weight: 900, style: "italic" }], headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
