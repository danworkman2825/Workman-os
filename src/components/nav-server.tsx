import { BackHome, Nav, type NavItem } from "@/components/nav";
import { family } from "@/lib/family";
import { features } from "@/lib/features";
import { schoolGlance } from "@/lib/school";
import { store } from "@/lib/store";

/**
 * Picks the bottom menu for whoever is holding the device. The app runs as a simple core:
 * Today, Calendar, Train, Goals and Wellbeing. Features a parent switched back on show under More.
 * - Dan and Sensi: Home (family), Calendar, Train (kids), Gym (their own), Parents.
 * - A teen: no tabs. Their own screen has it all, and other screens get one button back to it.
 * - Kids: Home (family), Me (their own page), School (once their grades are coming in), Train, Calendar.
 * - The kitchen iPad: Board, Gigs, Calendar, Train, Parents.
 * Rendered inside <Suspense> in the root layout so it never holds up the page.
 */
export async function NavForViewer() {
  const [me, gigs, on] = await Promise.all([store.me(), family.gigs().catch(() => []), features()]);

  const extras = (kid: boolean): NavItem[] =>
    [
      on.prizes ? { href: kid && me ? `/me/${me.slug}/prizes` : "/prizes", label: "Prize store", icon: "prizes" as const, note: "Spend your points" } : null,
      on.reading ? { href: "/read", label: "Reading", icon: "read" as const, note: "Finished books and the family tower" } : null,
      on.mvscl ? { href: "/mvscl", label: "MVSCL", icon: "mvscl" as const, note: "Pillars and the Sunday review" } : null,
      on.jarvis ? { href: "/jarvis", label: "Jarvis", icon: "jarvis" as const, note: "Ask anything" } : null,
    ].filter((x): x is NonNullable<typeof x> => x !== null);

  if (me?.role === "parent") {
    const toPay = gigs.filter((g) => g.status === "done").length;
    const parents: NavItem = { href: "/parents", label: "Parents", icon: "parents", note: toPay ? `Payday: ${toPay} to pay` : "Payday, jobs, goals", badge: toPay };
    const tabs: NavItem[] = [
      { href: "/", label: "Home", icon: "home" },
      { href: "/calendar", label: "Calendar", icon: "cal" },
      { href: "/training", label: "Train", icon: "train" },
      { href: "/gym", label: "Gym", icon: "gym" },
    ];
    const more = extras(false);
    return more.length ? <Nav tabs={tabs} more={[parents, ...more]} /> : <Nav tabs={[...tabs, parents]} />;
  }

  // A teen's own screen is the menu. Everywhere else, one button goes back to it.
  if (me?.role === "teen") return <BackHome href={`/me/${me.slug}`} />;

  if (me) {
    const forMe = gigs.filter((g) => g.status === "open" && (!g.forPerson || g.forPerson === me.id)).length;
    const hasSchool = (await schoolGlance().catch(() => null))?.has(me.id);
    const calendar: NavItem = { href: "/calendar", label: "Calendar", icon: "cal" };
    const tabs: NavItem[] = [
      { href: "/", label: "Home", icon: "home" },
      { href: `/me/${me.slug}`, label: "Me", icon: "me", badge: forMe },
      ...(hasSchool ? [{ href: `/school/${me.slug}`, label: "School", icon: "school" as const }] : []),
      { href: "/training", label: "Train", icon: "train" },
    ];
    const more = extras(true);
    // Five at most, counting More.
    return hasSchool && more.length ? <Nav tabs={tabs} more={[calendar, ...more]} /> : <Nav tabs={[...tabs, calendar]} more={more} />;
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
