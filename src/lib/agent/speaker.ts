import "server-only";
import { actingAs } from "@/lib/acting";
import { store } from "@/lib/store";
import type { Person } from "@/lib/types";
import { agentRole, type Speaker } from "./registry";

// Ages for tone. Birth years live in wos_people.birth_year; these are the fallback.
const AGE_BY_SLUG: Record<string, number> = { leo: 16, rocky: 9, goldie: 7, rome: 4 };
const AGE_BY_ROLE: Partial<Record<Person["role"], number>> = { teen: 15, kid: 8, little: 4 };

/**
 * Who is talking to Jarvis: the person who entered their PIN on the kitchen iPad (acting-as cookie),
 * otherwise the person signed in on their own phone. Null means "pick who you are first".
 */
export async function currentSpeaker(): Promise<{ speaker: Speaker | null; people: Person[]; onKitchen: boolean }> {
  const [people, acting, me] = await Promise.all([store.people(), actingAs(), store.me()]);
  const id = acting ?? me?.id ?? null;
  const p = people.find((x) => x.id === id) ?? null;
  const onKitchen = !me;
  if (!p || !agentRole(p)) return { speaker: null, people, onKitchen };
  const age = p.role === "parent" ? null : (AGE_BY_SLUG[p.slug] ?? AGE_BY_ROLE[p.role] ?? null);
  return { speaker: { ...p, age }, people, onKitchen };
}
