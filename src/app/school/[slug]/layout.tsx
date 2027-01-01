import { KidThemeMark } from "@/components/kid-theme";

/** Puts a kid's own colors on every page under theirs. */
export default async function SchoolLayout({ children, params }: LayoutProps<"/school/[slug]">) {
  const { slug } = await params;
  return (
    <>
      <KidThemeMark slug={slug} />
      {children}
    </>
  );
}
