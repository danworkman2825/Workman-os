/**
 * A picture for each kind of job, for kids who don't read yet. Goes by words in the job's title, so a job
 * a parent adds or renames gets one too. First match wins: the specific words come before the general ones.
 */
const RULES: [RegExp, string][] = [
  [/costume|dress[- ]?up/i, "costumes"],
  [/silverware|fork|spoon|utensil/i, "silverware"],
  [/teeth|tooth/i, "teeth"],
  [/pajama|pjs?\b|jammies|bedtime|go to bed/i, "pajamas"],
  [/potty|toilet|bathroom/i, "potty"],
  [/shoe|boots|sneaker/i, "shoes"],
  [/laundry|hamper|dirty clothes|socks|towel|fold/i, "laundry"],
  [/dressed|clothes|shirt/i, "dressed"],
  [/\b(dogs?|cats?|pets?|puppy|puppies|feed)\b/i, "dogs"],
  [/dish|plates?\b|cups?\b/i, "dishes"],
  [/table/i, "table"],
  [/hands|face\b/i, "hands"],
  [/bath|shower|tub\b/i, "bath"],
  [/\bbed\b/i, "bed"],
  [/trash|garbage|recycl/i, "trash"],
  [/\b(read|books?|story|stories)\b/i, "book"],
  [/plant|flower|garden|water/i, "plants"],
  [/sweep|vacuum|floor|mop|crumb/i, "sweep"],
  [/toy|tidy|room|pick up|clean up|blocks/i, "toys"],
];

export const jobPicture = (title: string) => `/art/jobs/${RULES.find(([re]) => re.test(title))?.[1] ?? "star"}.webp`;
export const WORKOUT_PICTURE = "/art/jobs/workout.webp";

/** The title as someone would say it out loud. */
export const spoken = (title: string) => title.replace(/\s*[+&]\s*/g, " and ").replace(/\s*\/\s*/g, " or ");
