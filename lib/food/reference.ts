/**
 * Generic reference foods (per 100 g), seeded for offline search and quick logging.
 * Values are typical published averages (USDA FoodData Central style) for the generic food,
 * not a specific brand: shown in the app as "reference values". Packaged products should be
 * logged by barcode (Open Food Facts) or by photographing the label.
 */
export interface RefFood {
  en: string;
  he: string;
  aliases: string;
  k: number; p: number; c: number; f: number;
  fib?: number; sug?: number; na?: number;
  g: number; // default serving in grams
  serving_en: string;
  serving_he: string;
}

export const REFERENCE_FOODS: RefFood[] = [
  { en: "Pita, white", he: "פיתה לבנה", aliases: "pita pitta פיתה", k: 275, p: 9.1, c: 55.7, f: 1.2, fib: 2.2, sug: 1.3, na: 536, g: 90, serving_en: "1 pita", serving_he: "פיתה אחת" },
  { en: "Pita, whole wheat", he: "פיתה מקמח מלא", aliases: "whole wheat pita פיתה מלאה", k: 266, p: 9.8, c: 55, f: 2.6, fib: 7.4, sug: 1, na: 527, g: 80, serving_en: "1 pita", serving_he: "פיתה אחת" },
  { en: "Bread, white", he: "לחם לבן", aliases: "bread toast לחם טוסט פרוסה", k: 265, p: 9, c: 49, f: 3.2, fib: 2.7, sug: 5, na: 490, g: 30, serving_en: "1 slice", serving_he: "פרוסה" },
  { en: "Bread, whole wheat", he: "לחם מלא", aliases: "whole wheat bread לחם מלא", k: 247, p: 13, c: 41, f: 3.4, fib: 7, sug: 6, na: 450, g: 30, serving_en: "1 slice", serving_he: "פרוסה" },
  { en: "Hummus", he: "חומוס", aliases: "hummus houmous חומוס", k: 166, p: 7.9, c: 14.3, f: 9.6, fib: 6, sug: 0.3, na: 379, g: 60, serving_en: "3 tbsp", serving_he: "3 כפות" },
  { en: "Tahini paste", he: "טחינה גולמית", aliases: "tahini tahina טחינה", k: 595, p: 17, c: 21, f: 54, fib: 9.3, sug: 0.5, na: 115, g: 15, serving_en: "1 tbsp", serving_he: "כף" },
  { en: "Falafel", he: "פלאפל", aliases: "falafel פלאפל", k: 333, p: 13.3, c: 31.8, f: 17.8, fib: 4.9, na: 294, g: 17, serving_en: "1 ball", serving_he: "כדור" },
  { en: "Shakshuka", he: "שקשוקה", aliases: "shakshuka שקשוקה", k: 110, p: 6, c: 6, f: 7, fib: 1.5, sug: 4, na: 300, g: 250, serving_en: "1 portion (2 eggs)", serving_he: "מנה (2 ביצים)" },
  { en: "Chicken schnitzel", he: "שניצל עוף", aliases: "schnitzel שניצל", k: 260, p: 18, c: 12, f: 15, fib: 0.6, na: 450, g: 130, serving_en: "1 schnitzel", serving_he: "שניצל" },
  { en: "Chicken breast, cooked", he: "חזה עוף מבושל", aliases: "chicken breast חזה עוף עוף", k: 165, p: 31, c: 0, f: 3.6, na: 74, g: 120, serving_en: "1 portion", serving_he: "מנה" },
  { en: "Egg", he: "ביצה", aliases: "egg eggs ביצה ביצים", k: 143, p: 12.6, c: 0.7, f: 9.5, na: 142, g: 50, serving_en: "1 egg", serving_he: "ביצה" },
  { en: "Cottage cheese 5%", he: "קוטג׳ 5%", aliases: "cottage קוטג קוטג'", k: 95, p: 11, c: 2.5, f: 5, na: 330, g: 100, serving_en: "100 g", serving_he: "100 גרם" },
  { en: "White cheese 5%", he: "גבינה לבנה 5%", aliases: "white cheese gvina levana גבינה לבנה", k: 95, p: 9, c: 3.5, f: 5, na: 360, g: 50, serving_en: "2 tbsp", serving_he: "2 כפות" },
  { en: "Yellow cheese", he: "גבינה צהובה", aliases: "yellow cheese gouda גבינה צהובה", k: 356, p: 25, c: 2.2, f: 27.4, na: 819, g: 25, serving_en: "1 slice", serving_he: "פרוסה" },
  { en: "Greek yogurt 0%", he: "יוגורט יווני 0%", aliases: "greek yogurt יוגורט יווני", k: 59, p: 10.2, c: 3.6, f: 0.4, sug: 3.2, na: 36, g: 150, serving_en: "1 cup", serving_he: "גביע" },
  { en: "Plain yogurt 3%", he: "יוגורט 3%", aliases: "yogurt יוגורט", k: 61, p: 3.5, c: 4.7, f: 3, sug: 4.7, na: 46, g: 200, serving_en: "1 cup", serving_he: "גביע" },
  { en: "Milk 3%", he: "חלב 3%", aliases: "milk חלב", k: 60, p: 3.3, c: 4.7, f: 3, sug: 4.7, na: 44, g: 240, serving_en: "1 cup", serving_he: "כוס" },
  { en: "Latte (3% milk)", he: "קפה הפוך", aliases: "latte cafe hafuch הפוך קפה", k: 50, p: 3, c: 4.5, f: 2.2, sug: 4.5, na: 40, g: 240, serving_en: "1 cup", serving_he: "כוס" },
  { en: "Oats", he: "שיבולת שועל", aliases: "oats oatmeal porridge שיבולת שועל קוואקר", k: 379, p: 13.2, c: 67.7, f: 6.5, fib: 10.1, sug: 1, na: 6, g: 40, serving_en: "1/2 cup", serving_he: "חצי כוס" },
  { en: "Granola", he: "גרנולה", aliases: "granola גרנולה", k: 471, p: 10, c: 64, f: 20, fib: 6, sug: 20, na: 30, g: 45, serving_en: "1/2 cup", serving_he: "חצי כוס" },
  { en: "Banana", he: "בננה", aliases: "banana בננה", k: 89, p: 1.1, c: 22.8, f: 0.3, fib: 2.6, sug: 12.2, na: 1, g: 120, serving_en: "1 banana", serving_he: "בננה" },
  { en: "Apple", he: "תפוח", aliases: "apple תפוח עץ", k: 52, p: 0.3, c: 13.8, f: 0.2, fib: 2.4, sug: 10.4, na: 1, g: 180, serving_en: "1 apple", serving_he: "תפוח" },
  { en: "Orange", he: "תפוז", aliases: "orange תפוז", k: 47, p: 0.9, c: 11.8, f: 0.1, fib: 2.4, sug: 9.4, na: 0, g: 150, serving_en: "1 orange", serving_he: "תפוז" },
  { en: "Medjool date", he: "תמר מג׳הול", aliases: "date dates תמר תמרים", k: 277, p: 1.8, c: 75, f: 0.2, fib: 6.7, sug: 66, na: 1, g: 24, serving_en: "1 date", serving_he: "תמר" },
  { en: "Cucumber", he: "מלפפון", aliases: "cucumber מלפפון", k: 15, p: 0.7, c: 3.6, f: 0.1, fib: 0.5, sug: 1.7, na: 2, g: 100, serving_en: "1 cucumber", serving_he: "מלפפון" },
  { en: "Tomato", he: "עגבנייה", aliases: "tomato עגבניה עגבנייה", k: 18, p: 0.9, c: 3.9, f: 0.2, fib: 1.2, sug: 2.6, na: 5, g: 120, serving_en: "1 tomato", serving_he: "עגבנייה" },
  { en: "Israeli salad (with oil)", he: "סלט ישראלי (עם שמן)", aliases: "israeli salad chopped salad סלט ישראלי סלט קצוץ", k: 60, p: 1, c: 4, f: 4.5, fib: 1.2, sug: 2.5, na: 150, g: 150, serving_en: "1 bowl", serving_he: "קערה" },
  { en: "Olive oil", he: "שמן זית", aliases: "olive oil oil שמן זית שמן", k: 884, p: 0, c: 0, f: 100, na: 2, g: 10, serving_en: "2 tsp", serving_he: "2 כפיות" },
  { en: "Butter", he: "חמאה", aliases: "butter חמאה", k: 717, p: 0.9, c: 0.1, f: 81, na: 11, g: 10, serving_en: "1 tsp", serving_he: "כפית" },
  { en: "Honey", he: "דבש", aliases: "honey דבש", k: 304, p: 0.3, c: 82.4, f: 0, sug: 82, na: 4, g: 21, serving_en: "1 tbsp", serving_he: "כף" },
  { en: "Rice, white, cooked", he: "אורז לבן מבושל", aliases: "rice אורז", k: 130, p: 2.7, c: 28.2, f: 0.3, fib: 0.4, sug: 0.1, na: 1, g: 150, serving_en: "1 cup", serving_he: "כוס" },
  { en: "Pasta, cooked", he: "פסטה מבושלת", aliases: "pasta spaghetti פסטה ספגטי", k: 158, p: 5.8, c: 30.9, f: 0.9, fib: 1.8, sug: 0.6, na: 1, g: 180, serving_en: "1 plate", serving_he: "צלחת" },
  { en: "Couscous, cooked", he: "קוסקוס מבושל", aliases: "couscous קוסקוס", k: 112, p: 3.8, c: 23.2, f: 0.2, fib: 1.4, na: 5, g: 150, serving_en: "1 cup", serving_he: "כוס" },
  { en: "Potato, boiled", he: "תפוח אדמה מבושל", aliases: "potato potatoes תפוח אדמה תפוחי אדמה", k: 87, p: 1.9, c: 20.1, f: 0.1, fib: 1.8, sug: 0.9, na: 4, g: 150, serving_en: "1 medium", serving_he: "בינוני" },
  { en: "Sweet potato, baked", he: "בטטה אפויה", aliases: "sweet potato בטטה", k: 90, p: 2, c: 20.7, f: 0.2, fib: 3.3, sug: 6.5, na: 36, g: 150, serving_en: "1 medium", serving_he: "בינונית" },
  { en: "Lentils, cooked", he: "עדשים מבושלות", aliases: "lentils עדשים", k: 116, p: 9, c: 20.1, f: 0.4, fib: 7.9, sug: 1.8, na: 2, g: 150, serving_en: "1 cup", serving_he: "כוס" },
  { en: "Chickpeas, cooked", he: "גרגרי חומוס מבושלים", aliases: "chickpeas garbanzo גרגרי חומוס", k: 164, p: 8.9, c: 27.4, f: 2.6, fib: 7.6, sug: 4.8, na: 7, g: 150, serving_en: "1 cup", serving_he: "כוס" },
  { en: "Tuna, canned in water", he: "טונה במים", aliases: "tuna טונה", k: 116, p: 25.5, c: 0, f: 0.8, na: 338, g: 112, serving_en: "1 can, drained", serving_he: "קופסה מסוננת" },
  { en: "Salmon, cooked", he: "סלמון מבושל", aliases: "salmon סלמון", k: 206, p: 22, c: 0, f: 12.4, na: 61, g: 150, serving_en: "1 fillet", serving_he: "פילה" },
  { en: "Ground beef 15% fat, cooked", he: "בשר בקר טחון מבושל", aliases: "ground beef minced beef burger בשר טחון קציצות המבורגר", k: 250, p: 26, c: 0, f: 15, na: 72, g: 120, serving_en: "1 portion", serving_he: "מנה" },
  { en: "Turkey breast deli slices", he: "פסטרמה הודו", aliases: "turkey deli pastrami פסטרמה הודו", k: 104, p: 17, c: 4, f: 2, na: 1000, g: 30, serving_en: "3 slices", serving_he: "3 פרוסות" },
  { en: "Avocado", he: "אבוקדו", aliases: "avocado אבוקדו", k: 160, p: 2, c: 8.5, f: 14.7, fib: 6.7, sug: 0.7, na: 7, g: 70, serving_en: "1/2 avocado", serving_he: "חצי אבוקדו" },
  { en: "Almonds", he: "שקדים", aliases: "almonds שקדים", k: 579, p: 21.2, c: 21.6, f: 49.9, fib: 12.5, sug: 4.4, na: 1, g: 30, serving_en: "1 handful", serving_he: "חופן" },
  { en: "Walnuts", he: "אגוזי מלך", aliases: "walnuts אגוזי מלך אגוזים", k: 654, p: 15.2, c: 13.7, f: 65.2, fib: 6.7, sug: 2.6, na: 2, g: 30, serving_en: "1 handful", serving_he: "חופן" },
  { en: "Peanut butter", he: "חמאת בוטנים", aliases: "peanut butter חמאת בוטנים", k: 588, p: 25, c: 20, f: 50, fib: 6, sug: 9, na: 17, g: 16, serving_en: "1 tbsp", serving_he: "כף" },
  { en: "Whey protein powder", he: "אבקת חלבון", aliases: "protein powder whey shake אבקת חלבון שייק חלבון", k: 400, p: 80, c: 8, f: 6, sug: 4, na: 200, g: 30, serving_en: "1 scoop", serving_he: "סקופ" },
  { en: "Cheese pizza", he: "פיצה גבינה", aliases: "pizza פיצה", k: 266, p: 11, c: 33, f: 10, fib: 2.3, sug: 3.6, na: 598, g: 107, serving_en: "1 slice", serving_he: "משולש" },
  { en: "Water", he: "מים", aliases: "water מים", k: 0, p: 0, c: 0, f: 0, na: 0, g: 250, serving_en: "1 glass", serving_he: "כוס" },
];
