import { Nav, type NavItem } from "@/components/nav";
import { brainReady } from "@/lib/agent/brain";
import { family } from "@/lib/family";
import { store } from "@/lib/store";

/**
 * Picks the bottom menu for whoever is holding the device. Five tabs at most:
 * - Dan and Sensi on their phones: the four they open daily, then More.
 * - Leo and the kids on their own phones: their four, then More.
 * - The kitchen iPad (no personal sign-in): the five that matter on the shared screen.
 * Rendered inside <Suspense> in the root layout so it never holds up the page.
 */
export async function NavForViewer() {
  const [me, gigs] = await Promise.all([store.me(), family.gigs().catch(() => [])]);

  if (me?.role === "parent") {
    const toPay = gigs.filter((g) => g.status === "done").length;
    const open = gigs.filter((g) => g.status === "open").length;
    const tabs: NavItem[] = [
      { href: "/", label: "Home", icon: "home" },
      { href: "/calendar", label: "Calendar", icon: "cal" },
      { href: "/mvscl", label: "MVSCL", icon: "mvscl" },
      { href: "/gym", label: "Gym", icon: "gym" },
    ];
    const more: NavItem[] = [
      { href: "/parents", label: "Parents", icon: "parents", note: toPay ? `Payday: ${toPay} to pay` : "Payday, jobs, goals", badge: toPay },
      { href: "/gigs", label: "Gigs", icon: "gigs", note: open === 1 ? "1 open" : `${open} open` },
      { href: "/training", label: "Train", icon: "train", note: "Kids' plans" },
      { href: "/jarvis", label: "Jarvis", icon: "jarvis", note: brainReady() ? "Ask anything" : "Use it in ChatGPT" },
    ];
    return <Nav tabs={tabs} more={more} />;
  }

  if (me) {
    const forMe = gigs.filter((g) => g.status === "open" && (!g.forPerson || g.forPerson === me.id)).length;
    const tabs: NavItem[] = [
      { href: "/", label: "Home", icon: "home" },
      { href: "/gigs", label: "Gigs", icon: "gigs", badge: forMe },
      { href: "/training", label: "Train", icon: "train" },
      { href: "/mvscl", label: "MVSCL", icon: "mvscl" },
    ];
    const more: NavItem[] = [
      { href: "/calendar", label: "Calendar", icon: "cal", note: "The family week" },
      { href: "/prizes", label: "Prize store", icon: "prizes", note: "Spend your points" },
      // Jarvis in the app only has a brain with an API key; Dan chose the ChatGPT connector only, so kids don't see it.
      ...(brainReady() ? [{ href: "/jarvis", label: "Jarvis", icon: "jarvis", note: "Ask anything" } as NavItem] : []),
    ];
    return <Nav tabs={tabs} more={more} />;
  }

  const open = gigs.filter((g) => g.status === "open").length;
  return (
    <Nav
      tabs={[
        { href: "/", label: "Board", icon: "home" },
        { href: "/gigs", label: "Gigs", icon: "gigs", badge: open },
        { href: "/calendar", label: "Calendar", icon: "cal" },
        { href: "/training", label: "Train", icon: "train" },
        { href: "/parents", label: "Parents", icon: "parents" },
      ]}
    />
  );
}
