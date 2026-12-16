import type { Program } from "../types";
import { goldieTumble } from "./goldie";
import { leoTrack } from "./leo";
import { rockyAllSport } from "./rocky";
import { romePlayLab } from "./rome";

export const PROGRAMS: Program[] = [leoTrack, rockyAllSport, goldieTumble, romePlayLab];
export const programByKey = (key: string) => PROGRAMS.find((p) => p.key === key) ?? null;
