import { KidThemeMark } from "@/components/kid-theme";

/** Puts a kid's own colors on every page under theirs. */
export default async function KidLayout({ children, params }: LayoutProps<"/me/[slug]">) {
  const { slug } = await params;
  return (
    <>
      <KidThemeMark slug={slug} />
      {children}
    </>
  );
}
