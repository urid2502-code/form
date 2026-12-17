/**
 * Free, on-server meal text parser (typed or spoken), Hebrew and English.
 * "2 eggs, a slice of whole wheat bread and 150g cottage" -> items with quantities and grams.
 * Unknown foods come back unmatched so the athlete can search or the AI parser (if enabled) can help.
 */
export interface FoodLite {
  id: number;
  name_en: string | null;
  name_he: string | null;
  aliases: string;
  serving_g: number | null;
}

export interface ParsedItem {
  text: string;
  foodId: number | null;
  grams: number | null;
  quantity: number;
  unit: string | null;
  estimated: boolean; // true when grams come from a default serving, not the athlete's words
}

const NUM_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, half: 0.5,
  אחד: 1, אחת: 1, שתי: 2, שני: 2, שניים: 2, שתיים: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חצי: 0.5,
};
const UNIT_GRAMS: Record<string, number | "serving"> = {
  g: 1, gr: 1, gram: 1, grams: 1, גרם: 1, "ג'": 1, kg: 1000, קילו: 1000, ml: 1, "מ\"ל": 1,
  cup: 240, cups: 240, כוס: 240,
  tbsp: 15, tablespoon: 15, כף: 15, כפות: 15,
  tsp: 5, teaspoon: 5, כפית: 5, כפיות: 5,
  slice: "serving", slices: "serving", פרוסה: "serving", פרוסות: "serving", פרוסת: "serving",
  piece: "serving", pieces: "serving", יחידה: "serving", יחידות: "serving", portion: "serving", מנה: "serving", מנות: "serving",
  can: "serving", קופסה: "serving", קופסת: "serving", כוסות: 240, scoop: "serving", סקופ: "serving", handful: "serving", חופן: "serving",
};

const SPLIT = /\s*(?:,|\+|;|\band\b|\bwith\b|\bplus\b|\s+עם\s+|\s+ו-?(?=[\u0590-\u05FF\d]))\s*/i;

function normalise(s: string) {
  return s.toLowerCase().replace(/[״"׳']/g, "").replace(/\s+/g, " ").trim();
}

function strip(s: string) {
  // Hebrew prefixes ה/ו/ב/של
  return s.replace(/\b(of|the|some)\b/g, " ").replace(/\s(של)\s/g, " ").replace(/\s+/g, " ").trim();
}

export function matchFood(text: string, foods: FoodLite[]): FoodLite | null {
  const t = normalise(text);
  if (!t) return null;
  const words = new Set(t.split(" ").flatMap((w) => (w.startsWith("ה") && w.length > 3 ? [w, w.slice(1)] : [w])));
  let best: { f: FoodLite; score: number } | null = null;
  for (const f of foods) {
    const names = [f.name_en ?? "", f.name_he ?? ""].map(normalise).filter(Boolean);
    const terms = new Set([...names, ...f.aliases.split(/\s+/)].map(normalise).filter((x) => x.length >= 2));
    let score = 0;
    for (const n of names) if (t === n.replace(/,/g, "")) score += 100;
    for (const term of terms) {
      if (term.includes(" ")) { if (t.includes(term)) score += 30 + term.length; continue; }
      if (words.has(term)) score += 20 + term.length;
      else if (term.length >= 4 && t.length >= 3 && term.startsWith(t)) score += 10 + t.length;
    }
    if (score > (best?.score ?? 0)) best = { f, score };
  }
  return best && best.score >= 23 ? best.f : null;
}

export function parseMealText(input: string, foods: FoodLite[]): ParsedItem[] {
  const parts = input.split(SPLIT).map((p) => p.trim()).filter(Boolean);
  return parts.map((part) => {
    let rest = normalise(part).replace(/(\d)\s*(g|gr|ml|kg)\b/g, "$1 $2").replace(/(\d)(גרם)/g, "$1 $2");
    let quantity = 1;
    let unit: string | null = null;
    const numMatch = rest.match(/^(\d+(?:[.,]\d+)?)\s*/);
    if (numMatch) { quantity = Number(numMatch[1].replace(",", ".")); rest = rest.slice(numMatch[0].length); }
    else {
      const w = rest.split(" ")[0];
      if (w in NUM_WORDS) { quantity = NUM_WORDS[w]; rest = rest.slice(w.length).trim(); }
    }
    const firstWord = rest.split(" ")[0];
    if (firstWord in UNIT_GRAMS) { unit = firstWord; rest = rest.slice(firstWord.length).trim(); }
    rest = strip(rest);
    const food = matchFood(rest, foods);
    let grams: number | null = null;
    let estimated = false;
    if (unit && UNIT_GRAMS[unit] !== "serving") grams = quantity * (UNIT_GRAMS[unit] as number);
    else if (food?.serving_g) { grams = quantity * food.serving_g; estimated = true; }
    return { text: part, foodId: food?.id ?? null, grams: grams === null ? null : Math.round(grams), quantity, unit, estimated };
  });
}
