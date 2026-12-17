import { dollars, JAR_LABEL, type Bucket } from "./types";

type Line = { personId: string; bucket: Bucket; cents: number; note: string; at: string };
export type MoneyMove = { personId: string; note: string; at: string; cents: number; match: number; tithing: number; from: Bucket | null };

/** One row per payment instead of one per jar: "Rake the leaves +$40 +$12 match". Take-outs stay one row each. */
export function groupLines(lines: Line[]): MoneyMove[] {
  const out: MoneyMove[] = [];
  const byKey = new Map<string, MoneyMove>();
  for (const l of lines) {
    if (l.cents < 0) {
      out.push({ personId: l.personId, note: l.note, at: l.at, cents: l.cents, match: 0, tithing: 0, from: l.bucket });
      continue;
    }
    const isMatch = l.note.startsWith("Parent match: ");
    const note = isMatch ? l.note.slice("Parent match: ".length) : l.note;
    const key = `${l.personId}|${note}|${l.at.slice(0, 16)}`;
    let m = byKey.get(key);
    if (!m) {
      m = { personId: l.personId, note, at: l.at, cents: 0, match: 0, tithing: 0, from: null };
      byKey.set(key, m);
      out.push(m);
    }
    if (isMatch) m.match += l.cents;
    else if (l.bucket === "tithing") m.tithing += l.cents;
    else m.cents += l.cents;
  }
  return out;
}

export function lineLabel(m: MoneyMove) {
  if (m.cents < 0) return `−${dollars(-m.cents)} ${m.from ? JAR_LABEL[m.from] : ""}`.trim();
  return `+${dollars(m.cents + m.tithing)}${m.match ? ` +${dollars(m.match)} match` : ""}`;
}
