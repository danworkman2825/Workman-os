import {
  Archive, Armchair, Bath, Blinds, Car, CookingPot, CupSoda, Dog, DoorOpen, Droplets, Flower2, Footprints, Home, Layers, Leaf, Mail, Microwave,
  Package, Refrigerator, Shirt, Shovel, Snowflake, Sofa, Sparkles, Sprout, Toilet, ToyBrick, Trash2, Trees, Utensils, UtensilsCrossed, Wind, type LucideIcon,
} from "lucide-react";

/** First match wins, so the specific words come before the general ones. */
const RULES: [RegExp, LucideIcon][] = [
  [/toilet/i, Toilet],
  [/poop/i, Shovel],
  [/snow|shovel/i, Snowflake],
  [/dog|cat|pet|feed/i, Dog],
  [/top rack/i, CupSoda],
  [/bottom rack|cook|dinner/i, CookingPot],
  [/dishwasher|dishes/i, Utensils],
  [/table/i, UtensilsCrossed],
  [/mirror|sink|counter|window/i, Droplets],
  [/bath|shower|tub/i, Bath],
  [/garbage|trash|recycl/i, Trash2],
  [/fridge|refrigerator/i, Refrigerator],
  [/microwave/i, Microwave],
  [/car\b|cars\b/i, Car],
  [/patio|furniture/i, Armchair],
  [/lawn|mow/i, Trees],
  [/lea(f|ves)|rake|clippings/i, Leaf],
  [/weed|flower|garden/i, Flower2],
  [/plant/i, Sprout],
  [/laundry|towel|clothes/i, Shirt],
  [/blind/i, Blinds],
  [/toy/i, ToyBrick],
  [/closet|pantry|organize/i, Archive],
  [/decoration|box/i, Package],
  [/mail/i, Mail],
  [/door/i, DoorOpen],
  [/stair/i, Layers],
  [/living room|couch/i, Sofa],
  [/sweep|vacuum|mop|floor/i, Wind],
  [/walk/i, Footprints],
  [/room|house|basement|garage/i, Home],
];

export function ChoreIcon({ title, size = 24, strokeWidth = 2 }: { title: string; size?: number; strokeWidth?: number }) {
  const I = RULES.find(([re]) => re.test(title))?.[1] ?? Sparkles;
  return <I size={size} strokeWidth={strokeWidth} className="flex-none" aria-hidden />;
}
