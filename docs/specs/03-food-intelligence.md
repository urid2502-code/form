FORM Food Intelligence — Native AI Nutrition Tracking

Build a complete native food logging and nutrition intelligence system that provides functionality comparable to the premium food logging features of MyFitnessPal, without requiring a MyFitnessPal Premium subscription.

The system must support:

* AI meal recognition from photographs.
* Automatic ingredient detection.
* Estimated portion sizes in grams.
* Calorie and macronutrient calculations.
* Barcode scanning.
* Nutrition label recognition using OCR.
* Voice-based meal logging.
* Natural language meal logging.
* Manual food search.
* Saved meals and recipes.
* Personal food history.
* Hebrew and English food recognition.
* Israeli food products and local cuisine.

Hybrid architecture

Implement a modular provider architecture supporting:

1. Open Food Facts API for packaged food barcode lookup.
2. USDA FoodData Central for standardized nutritional information.
3. Apple Vision and AVFoundation for native barcode scanning and nutrition label OCR.
4. Multimodal AI models such as Gemini, Claude, and GPT for food recognition and portion estimation.
5. Optional Passio Nutrition AI and LogMeal integrations.

Benchmark the available providers using actual food photographs and known portion weights before selecting a default provider.

Evaluate recognition accuracy, portion estimation error, Israeli food coverage, response latency, privacy, API costs, and reliability.

Prioritize free and on-device capabilities wherever possible.

Food recognition workflow

When the user photographs a meal:

1. Detect individual food items.
2. Estimate the quantity of each item.
3. Identify potentially hidden ingredients such as cooking oil, butter, sauces, and dressings.
4. Retrieve nutritional information from reliable databases.
5. Calculate calories and nutrients deterministically.
6. Present estimated quantities and uncertainty.
7. Allow the user to correct ingredients and quantities.
8. Recalculate nutritional values immediately.
9. Save the confirmed meal.
10. Update the daily nutrition dashboard.
11. Notify the Nutrition Intelligence Agent.
12. Recalculate relevant coaching recommendations.

Do not present visual portion estimates as exact measurements.

Barcode workflow

Scan barcodes locally using native iOS frameworks.

Search the local food cache first, followed by Open Food Facts and other authorized food databases.

If the product is not found, ask the user to photograph its nutritional label.

Extract and validate:

* Product name.
* Serving size.
* Calories per 100 grams.
* Protein.
* Carbohydrates.
* Fat.
* Fiber.
* Sugar.
* Sodium.
* Available micronutrients.

Support Hebrew nutritional labels and distinguish per-serving values from per-100-gram values.

Save confirmed products to the personal food database.

Nutrition agent collaboration

Send confirmed food records to the Nutrition Intelligence Agent and the Nutrition Coach.

Allow the Head Coach, Running Coach, Strength Coach, and Recovery Coach to use relevant nutritional summaries.

Adjust fueling recommendations based on upcoming workouts, completed training sessions, recovery needs, and remaining nutritional targets.

Prevent duplicate records across FORM, Apple Health, and MyFitnessPal.

Cost optimization

* Prefer on-device barcode scanning and OCR.
* Cache verified product data.
* Avoid unnecessary AI calls.
* Use deterministic nutritional calculations.
* Implement configurable AI providers.
* Track API usage and estimated costs.
* Set monthly spending limits.
* Require user approval before activating paid services.
* Support offline access to previously saved products.

User experience

Create a prominent food logging button with four options:

* Scan Meal
* Scan Barcode
* Speak
* Type

Make logging a typical meal possible within seconds.

Create a beautiful camera interface, editable recognition results, instant macro recalculation, and a one-tap confirmation flow.

Use relevant Claude Skills and specialized development subagents. Search for and securely install missing relevant skills when authorized.

Implement real functionality, automated tests, provider adapters, and graceful fallbacks.

Make FORM capable of operating as a standalone nutrition tracker while retaining optional MyFitnessPal synchronization.

Do not make MyFitnessPal a mandatory dependency.