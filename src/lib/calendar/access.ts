import "server-only";
import { currentParent } from "../acting";
import { isDemo, store } from "../store";

/** Parents edit the calendar from their phones (the kitchen account can't write events). */
export async function calendarEditor() {
  const me = await store.me();
  if (me?.role === "parent") return me;
  if (isDemo) return currentParent();
  return null;
}
