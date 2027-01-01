import { isSlug, nameFrom } from "@/lib/own-app";

export async function GET(_: Request, { params }: RouteContext<"/my/[slug]/manifest">) {
  const { slug } = await params;
  if (!isSlug(slug)) return new Response("Not found", { status: 404 });
  const icon = (size: number, purpose: string) => ({ src: `/my/${slug}/icon?v=2&size=${size}`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return Response.json(
    {
      id: `/my/${slug}`,
      name: nameFrom(slug),
      short_name: nameFrom(slug),
      start_url: `/me/${slug}`,
      scope: "/",
      display: "standalone",
      background_color: "#f3f5f2",
      theme_color: "#f3f5f2",
      icons: [icon(192, "any"), icon(512, "any"), icon(512, "maskable")],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
