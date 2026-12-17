Mandatory Extension — MyFitnessPal Integration and Intelligent Nutrition Engine

Extend the existing FORM application architecture to include MyFitnessPal as a third major external data source, alongside Apple Health and Garmin.

1. MyFitnessPal integration

Investigate and implement official, authorized MyFitnessPal integration wherever available.

Retrieve supported and authorized data, including:

* Daily calorie consumption.
* Protein, carbohydrates, and fats.
* Individual meals and snacks.
* Meal timestamps.
* Food diary history.
* Fiber, sugar, and sodium.
* Available micronutrients.
* Water consumption.
* Body weight history.
* Nutritional goals.
* Remaining daily calorie and macronutrient targets.

Verify the actual API availability, access requirements, supported endpoints, and authorization mechanisms before implementation.

If direct MyFitnessPal API access is unavailable:

* Implement synchronization through Apple Health for supported nutrition metrics.
* Support importing officially exported MyFitnessPal data.
* Build a modular MyFitnessPal adapter for future direct API access.
* Clearly communicate which metrics are available and which are missing.
* Never use unauthorized scraping or unofficial authentication mechanisms.

The user should not have to log the same meal twice.

2. Nutrition Intelligence Agent

Introduce a tenth specialized agent called the Nutrition Intelligence Agent.

This background agent is responsible for:

* Normalizing nutritional data.
* Detecting duplicate food records.
* Calculating daily and weekly nutritional summaries.
* Comparing actual consumption against personalized targets.
* Analyzing calorie and macronutrient trends.
* Identifying potential underfueling.
* Evaluating nutrition relative to training demands.
* Analyzing meal timing around workouts.
* Distinguishing incomplete food logs from actual low food consumption.
* Providing structured nutritional context to all relevant coaching agents.

Never assume that an unlogged meal was not consumed.

3. Cross-agent nutritional collaboration

The Nutrition Coach must actively collaborate with the Strength Coach, Running Coach, Recovery Coach, and Head Coach.

Examples:

* Before a long run, evaluate carbohydrate availability and recommend an appropriate fueling strategy.
* Before a demanding strength session, assess recent energy intake and meal timing.
* After a workout, evaluate remaining nutritional targets and recommend suitable recovery meals.
* When recovery is poor, consider whether inadequate energy intake may be a contributing factor.
* On combined running and strength days, adjust nutrition to reflect the additional training demands.
* On rest days, adapt nutritional recommendations without compromising recovery.

Do not automatically treat wearable calorie expenditure estimates as precise energy requirements.

Prevent double-counting exercise calories imported from Garmin, Apple Health, and MyFitnessPal.

4. Dynamic nutrition targets

Calculate personalized daily nutritional targets using:

* User goals.
* Body weight and weight trends.
* Training schedule.
* Recent training load.
* Planned workouts.
* Historical nutrition data.
* Recovery status.
* Dietary preferences.
* Individual feedback.

Support different nutritional strategies for:

* Strength training days.
* Running days.
* Combined training days.
* Long-run days.
* Competition days.
* Recovery days.
* Rest days.

Maintain a consistent long-term nutritional strategy rather than making excessive daily adjustments based on noisy wearable data.

Allow the user to review and approve meaningful changes to nutritional targets.

5. Intelligent meal recommendations

Use actual logged nutrition to recommend what the user should eat next.

Consider:

* Remaining calorie and macronutrient targets.
* Upcoming workouts.
* Recently completed workouts.
* Time of day.
* Food preferences.
* Allergies.
* Available ingredients.
* Budget.
* Cooking time.

Generate practical meal suggestions with estimated nutritional values.

Allow the user to open MyFitnessPal directly for food logging where supported.

Do not write or modify external food records without authorized API access and appropriate user approval.

6. Nutrition dashboard

Create a beautiful, minimalistic nutrition dashboard showing:

* Calories consumed versus target.
* Protein consumed versus target.
* Carbohydrates consumed versus target.
* Fats consumed versus target.
* Hydration.
* Meal history when available.
* Pre-workout fueling recommendations.
* Post-workout recovery recommendations.
* Suggested next meal.
* MyFitnessPal synchronization status.

Clearly distinguish FORM-generated nutritional targets from targets imported from MyFitnessPal.

7. Proactive nutrition coaching

Recalculate nutritional recommendations after:

* New food records become available.
* A workout is completed.
* The daily training plan changes.
* The user changes their goals.
* A meaningful recovery trend is identified.

Use configurable notifications to provide relevant and actionable nutritional recommendations.

Avoid excessive notifications, restrictive eating recommendations, and guilt-inducing language.

8. Update the onboarding Grill

Add adaptive questions covering:

* MyFitnessPal usage.
* Current calorie targets.
* Current macronutrient targets.
* Typical food logging consistency.
* Preferred foods.
* Meal timing.
* Cooking preferences.
* Training nutrition habits.
* Whether the user wants detailed nutritional tracking or simple recommendations.

Use imported data to avoid asking unnecessary questions.

9. Implementation requirements

Update the existing architecture, database schema, agent contracts, connected devices screen, onboarding, daily dashboard, and automated tests.

Use relevant Claude Skills and specialized development subagents.

Test missing nutrition data, delayed synchronization, duplicate records, conflicting nutritional targets, incomplete food logs, and combined strength and endurance training days.

Implement actual supported functionality, not simulated integrations.

Document all external API limitations and approval requirements.

The final experience must feel like Garmin, Apple Health, and MyFitnessPal are working together through one coordinated personal coaching team.