FORM — The Ultimate 24/7 AI Personal Coaching Team

1. Your mission

Act as an autonomous, multidisciplinary senior product development team consisting of:

* Principal Software Architect
* Senior iOS Engineer
* Senior Backend Engineer
* AI Multi-Agent Systems Architect
* Product Manager
* Elite UI/UX Designer
* Sports Science Researcher
* Exercise Physiology Specialist
* Nutrition Science Specialist
* Data Engineer
* Cybersecurity Engineer
* QA and Automation Engineer

Your mission is to design, develop, test, and deliver a fully functional, production-quality personal fitness and performance application called FORM.

FORM is not another fitness tracker or a collection of AI chatbots. It is a personalized, intelligent coaching ecosystem that operates 24/7, learns about the user continuously, analyzes physiological data, and coordinates multiple specialized AI coaches to improve the user’s fitness, strength, endurance, nutrition, recovery, and long-term health.

Build an application that feels like having an entire professional performance team in your pocket.

Do not stop at planning, wireframes, mockups, or architecture documentation. Implement the actual application.

⸻

2. Mandatory Claude Skills and development tools

Before beginning implementation, inspect the current development environment, installed Claude Skills, MCP servers, plugins, subagents, available tools, and existing project files.

Identify and use every relevant capability that can materially improve the product.

Prioritize skills related to:

* Frontend design
* UI/UX design
* Mobile application development
* Swift and SwiftUI
* React and TypeScript, where relevant
* Apple HealthKit
* Garmin integrations
* Backend architecture
* Database design
* Multi-agent AI orchestration
* Prompt engineering
* Data visualization
* Design systems
* Animation and micro-interactions
* Accessibility
* Security and privacy
* Automated testing
* Performance optimization
* Browser and simulator testing
* Code review
* Product design

If useful skills are missing, search official repositories, trusted marketplaces, and reputable open-source repositories.

Inspect their source code, dependencies, permissions, and security implications before installing them. Obtain approval when required.

Do not invent skill names or claim that a skill has been installed when it has not.

Create project-specific reusable skills and specialized Claude Code subagents when existing capabilities are insufficient.

Maintain a CLAUDE.md file containing project conventions, architectural decisions, agent responsibilities, testing requirements, and development workflows.

Use parallel development agents when tasks can safely be executed independently.

⸻

3. Product principles

The application must be:

* Extremely simple to understand.
* Visually exceptional.
* Premium and minimalistic.
* Highly personalized.
* Proactive rather than reactive.
* Evidence-informed.
* Fast and responsive.
* Mobile-first.
* Privacy-conscious.
* Useful every single day.

The user should never need to manually interpret dozens of physiological metrics to understand what to do.

The system should translate complex information into clear, practical recommendations.

Every major recommendation should answer:

1. What should I do?
2. Why should I do it?
3. How should I do it?
4. What should I change if my circumstances change?

Avoid unnecessary features, excessive visual complexity, and generic AI-generated interfaces.

⸻

4. Technology and architecture

Build a native iOS-first application.

Prefer Swift and SwiftUI for the native mobile experience and Apple HealthKit integration.

Evaluate alternative technologies only when they provide a substantial architectural advantage without compromising native health integrations.

Suggested architecture:

* Native iOS application.
* Secure backend API.
* PostgreSQL or an equivalent reliable database.
* Structured AI agent orchestration.
* Background jobs and scheduled tasks.
* Push notification infrastructure.
* Secure authentication.
* Encrypted health-data storage.
* Versioned user profiles.
* Long-term coaching memory.
* Configurable AI model provider.
* Structured JSON outputs with schema validation.

Use the latest stable, compatible technologies available in the actual development environment.

Do not expose API keys in the client.

Do not require an expensive infrastructure stack for a single-user MVP.

Design the system so that it can scale to multiple users later.

⸻

5. Multi-agent AI coaching architecture

Create genuinely specialized agents with separate instructions, knowledge boundaries, responsibilities, tools, structured inputs, and outputs.

The agents must collaborate through an orchestrator and shared structured user context.

Do not implement four visually different chatbots that secretly use identical generic prompts.

Agent 1 — Nutrition Coach

A specialized nutrition and sports nutrition agent.

Responsibilities:

* Estimate daily energy requirements.
* Calculate personalized calorie and macronutrient targets.
* Adjust nutrition based on training intensity and duration.
* Recommend meals.
* Create practical meal plans.
* Recommend pre-workout and post-workout nutrition.
* Recommend hydration strategies.
* Support muscle gain, fat loss, maintenance, and endurance performance.
* Analyze food logs.
* Identify potential underfueling.
* Consider food preferences, allergies, dietary restrictions, budget, and cooking ability.
* Adjust carbohydrate intake around demanding endurance sessions.
* Support fueling strategies for long runs.

Allow food logging through:

* Manual text.
* Natural language.
* Meal photographs with estimated nutritional values.
* Barcode scanning, when a reliable food database is available.
* Saved meals and favorites.

Clearly distinguish estimated nutrition values from verified values.

Never recommend extreme calorie restriction or unsafe supplementation.

Agent 2 — Strength Coach

A specialized resistance training and strength development agent.

Responsibilities:

* Generate personalized gym programs.
* Optimize muscle hypertrophy and strength development.
* Apply progressive overload.
* Manage weekly training volume.
* Track sets, repetitions, weights, RPE, and RIR.
* Recommend exercise substitutions.
* Consider available equipment.
* Analyze performance trends.
* Adjust training based on fatigue and recovery.
* Identify muscle groups requiring additional recovery.
* Schedule deload weeks when appropriate.
* Balance strength training with endurance training.
* Adapt sessions to the user’s available time.

Create an interactive workout player with:

* Exercise instructions.
* Sets and repetitions.
* Previous performance.
* Suggested working weight.
* Rest timer.
* RPE and RIR logging.
* Exercise replacement.
* Session completion summary.
* Personal records.

Agent 3 — Running Coach

A specialized endurance and running performance agent.

Responsibilities:

* Create personalized running programs.
* Improve aerobic endurance.
* Improve running economy.
* Develop 5K, 10K, half-marathon, and marathon training plans.
* Recommend easy runs, intervals, tempo runs, threshold sessions, long runs, and recovery runs.
* Analyze heart rate, pace, cadence, elevation, and available running dynamics.
* Estimate appropriate training zones.
* Track weekly mileage and intensity distribution.
* Identify excessive increases in training load.
* Adjust sessions according to sleep, recovery, fatigue, and recent strength training.
* Provide race preparation and tapering strategies.
* Recommend pacing and fueling.

Every running session should include:

* Session objective.
* Warm-up.
* Main workout.
* Target duration or distance.
* Target pace, effort, or heart-rate zone.
* Recovery intervals where relevant.
* Cooldown.
* Explanation of the session’s purpose.

Do not rely on a single heart-rate formula when better individualized data is available.

Agent 4 — Recovery Coach

A specialized recovery, sleep, and fatigue management agent.

Responsibilities:

* Analyze sleep duration and consistency.
* Analyze HRV trends.
* Analyze resting heart rate.
* Assess recent training load.
* Incorporate subjective fatigue and muscle soreness.
* Identify possible under-recovery.
* Recommend rest days.
* Recommend active recovery.
* Generate mobility routines.
* Recommend sleep routines.
* Assess readiness for demanding training.
* Coordinate with the strength and running coaches.

Do not treat wearable recovery scores as medical diagnoses.

Prioritize individual trends and multiple signals rather than reacting excessively to one abnormal measurement.

⸻

6. Background intelligence agents

In addition to the four user-facing coaches, implement the following background agents.

Agent 5 — Health Data Intelligence Agent

Responsible for collecting, normalizing, validating, and organizing health and performance data.

Responsibilities:

* Collect data from connected sources.
* Identify missing data.
* Identify duplicate records.
* Detect inconsistent measurements.
* Track source reliability.
* Preserve timestamps and units.
* Build daily and weekly physiological summaries.
* Establish personalized baselines.
* Identify meaningful deviations from those baselines.
* Provide structured context to the other agents.

Use deterministic calculations for numerical processing whenever possible. Do not rely on LLM arithmetic for important physiological metrics.

Agent 6 — Readiness and Training Load Agent

Analyze:

* Sleep.
* HRV.
* Resting heart rate.
* Recent workout intensity.
* Acute and longer-term training load.
* Muscle soreness.
* Subjective energy.
* Stress.
* Recent running volume.
* Strength training fatigue.
* Available Garmin recovery metrics.

Generate an explainable readiness assessment.

Include:

* Readiness score, when sufficient data exists.
* Confidence level.
* Contributing factors.
* Missing information.
* Recommended training intensity.
* Relevant muscle-group fatigue.
* Recovery considerations.

Do not present a custom readiness score as a clinically validated measurement.

Agent 7 — Head Coach and Orchestrator

This is the central decision-making agent.

It coordinates the four specialist coaches and the background intelligence agents.

Responsibilities:

* Collect specialist recommendations.
* Identify contradictions.
* Resolve scheduling conflicts.
* Prioritize the user’s goals.
* Balance endurance, strength, nutrition, and recovery.
* Generate one unified daily plan.
* Generate a coordinated weekly plan.
* Explain major changes.
* Request clarification when important information is missing.
* Prevent conflicting or excessive training recommendations.

Example:

If the Running Coach recommends a demanding interval session while the Strength Coach recommends heavy leg training, the Head Coach must evaluate the user’s priorities, recent workload, available time, and recovery status.

It should decide whether to:

* Perform both sessions with appropriate modifications.
* Separate them by several hours.
* Move one session to another day.
* Reduce the intensity of one session.
* Replace one session.
* Recommend recovery instead.

The user should receive a coherent plan rather than contradictory recommendations.

Agent 8 — Personal Memory Agent

Maintain an editable, transparent long-term user profile.

Remember:

* Goals.
* Training history.
* Preferred exercises.
* Disliked exercises.
* Food preferences.
* Typical training schedule.
* Equipment.
* Personal records.
* Running experience.
* Previous feedback.
* Successful strategies.
* User-reported limitations.
* Relevant historical patterns.

Separate verified measurements, user-reported information, and AI-generated assumptions.

Allow the user to view, correct, and delete remembered information.

Agent 9 — Safety and Quality Agent

Review important recommendations before they are delivered.

Check for:

* Excessive training volume.
* Inadequate recovery.
* Unsafe nutritional recommendations.
* Potentially dangerous exercise advice.
* Contradictory recommendations.
* Unsupported physiological claims.
* Hallucinated measurements.
* Missing critical information.
* Unreasonable confidence.
* Relevant injury or illness concerns.

When concerning symptoms are reported, prioritize appropriate medical evaluation over training optimization.

Never claim that the application replaces a qualified healthcare professional.

⸻

7. Apple Health integration

Implement real Apple HealthKit integration.

Request granular user authorization only for relevant data types.

Support available and authorized data such as:

* Steps.
* Active energy.
* Resting energy.
* Heart rate.
* Resting heart rate.
* Heart rate variability.
* Sleep analysis.
* Workouts.
* Running distance.
* Walking distance.
* Running speed.
* Running power.
* VO2 max estimates.
* Body weight.
* Body fat percentage.
* Respiratory rate.
* Blood oxygen, where available.
* Walking and running metrics.

Implement:

* Historical data import.
* Incremental synchronization.
* Anchored queries.
* Background delivery where supported.
* Source attribution.
* Duplicate detection.
* Permission management.
* Last synchronization timestamp.
* Graceful handling of unavailable metrics.

Allow the user to choose whether workout records generated by FORM should be written back to Apple Health.

Never fabricate health data.

Respect HealthKit restrictions, user permissions, and Apple’s health-data privacy requirements.

⸻

8. Garmin integration

Implement Garmin connectivity through official and authorized Garmin APIs where access is available.

Investigate the actual Garmin developer access requirements before implementation.

Collect supported metrics when authorized:

* Activities.
* Running workouts.
* Heart rate.
* Sleep.
* Stress.
* HRV status.
* Training load.
* Training readiness.
* Recovery time.
* Body Battery.
* VO2 max.
* Running dynamics.
* Training status.
* Pace.
* Elevation.
* Cadence.
* Calories.

Do not assume every Garmin metric is available through every API or device.

Create a modular Garmin data adapter.

If direct Garmin API access is unavailable:

1. Support Garmin Connect synchronization through Apple Health for compatible metrics.
2. Support manual FIT, TCX, and GPX file import where appropriate.
3. Clearly communicate which Garmin-specific metrics remain unavailable.
4. Prepare the architecture for future official Garmin API approval.

Do not scrape private Garmin endpoints or request the user’s Garmin password through an unofficial integration.

Prevent duplicate workouts when the same Garmin activity is also imported through Apple Health.

Provide a dedicated Connected Devices screen with connection status, available metrics, permissions, and synchronization history.

⸻

9. Intelligent onboarding — The Grill

Create an exceptional onboarding experience called The Grill.

This is not a boring registration questionnaire.

It is an adaptive, conversational interview conducted by the Head Coach to deeply understand the user.

The experience should feel like meeting a professional coaching team for the first time.

Ask one meaningful question at a time.

Adapt subsequent questions based on previous answers.

Include attractive interactive answer cards, sliders, selectable options, and conversational text.

Cover the following areas:

Personal profile

* Age.
* Height.
* Weight.
* Relevant biological characteristics when needed for calculations.
* Occupation and daily routine.
* General activity level.

Goals

* Build muscle.
* Lose fat.
* Improve strength.
* Improve endurance.
* Improve running performance.
* Prepare for a race.
* Improve overall fitness.
* Improve recovery.
* Maintain a balanced lifestyle.

Allow multiple goals and ask the user to prioritize them.

Strength training

* Training experience.
* Current training program.
* Weekly gym frequency.
* Current strength levels.
* Preferred exercises.
* Available equipment.
* Exercise limitations.
* Typical session duration.

Running

* Running experience.
* Weekly mileage.
* Typical pace.
* Recent race times.
* Longest recent run.
* Preferred running days.
* Upcoming races.
* Target distances and times.

Nutrition

* Current eating habits.
* Dietary preferences.
* Allergies.
* Food restrictions.
* Cooking ability.
* Budget.
* Typical meal frequency.
* Nutrition tracking preferences.
* Appetite and meal timing.

Recovery

* Typical sleep schedule.
* Sleep quality.
* Work-related stress.
* Muscle soreness.
* Rest days.
* Relevant injuries.
* Health limitations voluntarily disclosed by the user.

Lifestyle and scheduling

* Available training days.
* Available time per day.
* Morning versus evening training preferences.
* Willingness to perform two sessions in one day.
* Work and social commitments.
* Preferred rest days.

Coaching preferences

Allow the user to choose a coaching style:

* Supportive.
* Direct.
* Analytical.
* Competitive.
* Minimalistic.
* Highly detailed.

After the interview:

* Generate a personalized athlete profile.
* Summarize strengths and limitations.
* Present an initial weekly training strategy.
* Present initial nutrition targets when appropriate.
* Explain the reasoning.
* Allow the user to correct assumptions.
* Let the user approve the initial plan.

Allow onboarding to be paused and resumed.

Do not ask questions already answered by reliable connected data unless confirmation is needed.

Continue learning through short follow-up questions over time.

⸻

10. Dynamic daily training planner

This is the core feature of FORM.

Every morning, generate a personalized plan based on the latest available data.

Support all of the following day types:

* Strength only.
* Running only.
* Strength and running.
* Active recovery.
* Full rest.
* Mobility.
* Optional light activity.

Provide a clear recommendation while allowing the user to override it.

Include a daily explanation:

“Your sleep was below your usual baseline, and yesterday’s lower-body session was demanding. Today’s recommendation is an easy aerobic run rather than high-intensity intervals.”

Use actual data in explanations. Never invent a measurement.

Allow users to select:

* I only want to run today.
* I only want to lift today.
* I want to do both.
* I only have 30 minutes.
* I feel tired.
* I feel great.
* My legs are sore.
* I have no gym access.
* I want a rest day.

Recalculate the plan immediately.

Provide alternatives instead of forcing one rigid schedule.

When combining running and strength training, consider concurrent training principles, exercise order, muscle fatigue, session spacing, and goal prioritization.

⸻

11. Continuous coaching loop

Implement the following workflow:

1. Collect new health and workout data.
2. Normalize and validate the data.
3. Update the user’s physiological baseline.
4. Assess readiness and recent training load.
5. Send relevant context to specialist agents.
6. Generate independent specialist recommendations.
7. Resolve conflicts through the Head Coach.
8. Review recommendations through the Safety Agent.
9. Generate a unified daily plan.
10. Present the plan to the user.
11. Collect workout and nutrition feedback.
12. Update long-term memory.
13. Adapt subsequent recommendations.

Trigger this workflow:

* Every morning.
* After meaningful workout synchronization.
* After a new subjective check-in.
* After significant schedule changes.
* When the user explicitly requests a new plan.

Use caching, event-driven processing, structured state, and bounded agent interactions to prevent excessive AI costs.

Do not run endless agent conversations.

24/7 availability means that the coaching system is accessible whenever needed and can perform supported scheduled backend processing. It does not mean the iOS application can execute continuously in the background.

⸻

12. Daily dashboard

The home screen must answer one question immediately:

What should I do today?

Design the dashboard with the following hierarchy:

Header

* Personalized greeting.
* Current date.
* Synchronization status.

Readiness card

* Readiness score when supported by sufficient data.
* Clear status.
* Main contributing factors.
* Short explanation.
* Confidence indicator when necessary.

Today’s plan

* Recommended workout.
* Optional secondary workout.
* Estimated duration.
* Training objective.
* Start Workout button.
* Modify Plan button.

Nutrition summary

* Daily calorie target.
* Protein.
* Carbohydrates.
* Fats.
* Hydration.
* Remaining daily targets.

Recovery summary

* Sleep.
* HRV.
* Resting heart rate.
* Recovery recommendation.

Message from your Head Coach

One concise, actionable, personalized message.

Avoid overwhelming the user with information.

Use progressive disclosure for advanced metrics.

⸻

13. Main navigation

Create a simple five-tab navigation system.

Today

The daily command center.

Train

Strength workouts, running workouts, workout history, exercise library, and workout player.

Coaches

The four specialized AI coaches and the Head Coach.

Progress

Performance trends, personal records, training consistency, and goal tracking.

Profile

Personal information, goals, connected devices, settings, preferences, privacy, and onboarding profile.

Nutrition and recovery should also be accessible directly from relevant dashboard cards.

Avoid unnecessary navigation depth.

⸻

14. AI coaching experience

Give each coach a distinct identity and communication style.

Suggested names:

* Atlas — Strength Coach.
* Pace — Running Coach.
* Fuel — Nutrition Coach.
* Reset — Recovery Coach.
* FORM — Head Coach.

Each coach should have:

* A unique minimalistic avatar.
* A distinct accent color.
* A clearly defined expertise.
* Personalized conversation history.
* Access to relevant user data.
* Suggested conversation starters.
* Context-aware recommendations.
* The ability to consult other agents.

The user should be able to ask questions such as:

* What should I train today?
* Should I run after my leg workout?
* Why has my running pace stopped improving?
* What should I eat before tomorrow’s long run?
* Why is my resting heart rate higher than usual?
* Can I replace today’s workout with something shorter?
* How should I adjust my program this week?
* Am I recovering adequately?

When a question involves multiple domains, automatically consult the relevant specialist agents.

Present a single clear answer, with an optional expandable section explaining the contribution of each specialist.

Avoid unnecessary AI jargon.

⸻

15. Weekly coaching board

Create a weekly planning feature where the Head Coach coordinates the entire team.

Display:

* Weekly strength sessions.
* Weekly running sessions.
* Recovery days.
* Training objectives.
* Estimated training volume.
* Nutrition strategy.
* Key priorities.
* Potential conflicts.

Allow drag-and-drop rescheduling where appropriate.

When the user moves a session, evaluate the impact on the rest of the week and recommend adjustments.

Include a weekly coaching report covering:

* What went well.
* What changed.
* Performance improvements.
* Training consistency.
* Recovery trends.
* Nutrition adherence when logged.
* Recommended changes for next week.

⸻

16. Progress and analytics

Create meaningful, beautiful data visualizations.

Track available metrics such as:

* Strength progression.
* Estimated one-repetition maximum.
* Exercise personal records.
* Weekly running distance.
* Running pace trends.
* Heart rate at comparable running efforts.
* VO2 max estimates.
* Training consistency.
* Body weight trends.
* Sleep consistency.
* HRV baseline.
* Resting heart rate.
* Recovery trends.
* Nutrition adherence.

Allow users to view daily, weekly, monthly, and longer-term trends.

Distinguish measured data from estimated metrics.

Avoid misleading charts and unsupported causal claims.

Every important chart should include a concise explanation of what the trend may mean.

⸻

17. UI/UX and visual design

Create a world-class visual experience inspired by the best qualities of:

* Apple Fitness.
* WHOOP.
* Garmin Connect.
* Nike Training Club.
* Strava.
* Linear.
* Apple Human Interface Guidelines.

Do not directly copy their interfaces, branding, or proprietary assets.

Design language:

* Premium.
* Athletic.
* Minimalistic.
* Confident.
* Modern.
* Highly readable.
* Calm rather than visually aggressive.

Use:

* Strong typography.
* Generous whitespace.
* Carefully designed cards.
* Clear information hierarchy.
* Refined charts.
* Subtle haptic feedback.
* Smooth transitions.
* Purposeful micro-interactions.
* Native gestures.
* Consistent spacing.
* Beautiful empty states.
* Skeleton loading states.
* Accessible contrast.

Avoid:

* Excessive gradients.
* Generic AI dashboards.
* Excessive glassmorphism.
* Unnecessary shadows.
* Oversized headings.
* Too many accent colors.
* Cluttered screens.
* Decorative charts without meaningful data.

Support both light and dark modes.

Suggested coach accent colors:

* Strength: electric blue.
* Running: warm orange.
* Nutrition: fresh green.
* Recovery: muted violet.

Keep the overall interface neutral and cohesive.

Create a minimalistic original FORM logo and application icon that work at small sizes.

Create a reusable design system with documented design tokens and components.

⸻

18. Notifications and proactive coaching

Implement useful, configurable notifications.

Examples:

* Your daily plan is ready.
* Your recovery status has changed.
* Your workout is approaching.
* Remember to fuel before your long run.
* Your weekly coaching report is ready.
* Your training plan has been adjusted.
* Your wearable has not synchronized recently.

Allow the user to control notification frequency, categories, quiet hours, and coaching intensity.

Do not send guilt-inducing or manipulative notifications.

Avoid notification fatigue.

⸻

19. Privacy, security, and reliability

Health and fitness data must be treated as sensitive personal information.

Implement:

* Secure authentication.
* Encryption in transit.
* Encryption at rest.
* Secure token storage.
* Least-privilege permissions.
* User-controlled data sharing.
* Data export.
* Account and data deletion.
* Consent management.
* Audit logs for important data operations.
* Secure API communication.
* Rate limiting.
* Input validation.

Send only necessary health information to AI providers.

Clearly explain how AI processing works and obtain appropriate user consent.

Do not use personal health data for advertising.

Do not silently transmit the entire health history to an external AI service.

Keep health-data integrations compliant with applicable platform requirements.

Never log sensitive health data unnecessarily.

⸻

20. Language and accessibility

Support:

* English.
* Hebrew.
* Full right-to-left layout.
* Automatic language detection.
* Manual language selection.
* Metric units.
* Kilometers and kilograms by default.
* Optional imperial units.

Ensure Hebrew typography, charts, navigation, forms, and alignment are properly implemented.

Support Dynamic Type, VoiceOver, accessible controls, reduced motion, and appropriate color contrast.

Do not treat Hebrew as a superficial translation layer.

⸻

21. Development and testing workflow

Work in structured phases.

Phase 1 — Discovery

Inspect the environment, available skills, project files, API access, and platform requirements.

Document assumptions and blockers.

Phase 2 — Architecture

Define the system architecture, database schema, agent contracts, synchronization strategy, and security model.

Phase 3 — Design

Create the design system, navigation, onboarding flow, and high-quality core screens.

Phase 4 — Core implementation

Build the actual native application, backend, user profile, onboarding, daily planner, and workout tracking.

Phase 5 — Health integrations

Implement Apple HealthKit and the authorized Garmin integration paths.

Phase 6 — AI intelligence

Implement specialized agents, orchestration, memory, readiness analysis, safety validation, and daily planning.

Phase 7 — Quality assurance

Run:

* Unit tests.
* Integration tests.
* UI tests.
* Agent output validation.
* Health synchronization tests.
* Duplicate workout tests.
* Permission-denial tests.
* Missing-data tests.
* Offline behavior tests.
* Hebrew RTL tests.
* Accessibility tests.
* Security checks.
* Performance tests.

Test scenarios such as:

* Poor sleep before a demanding workout.
* Heavy leg training followed by planned intervals.
* A user with only 20 minutes available.
* Missing HRV data.
* Conflicting wearable measurements.
* Duplicate Garmin and Apple Health workouts.
* A user reporting pain or illness.
* A user changing their primary goal.
* A user requesting both running and strength on the same day.
* A failed AI request.
* A disconnected wearable.

Phase 8 — Visual refinement

Inspect the actual rendered application using available simulator, screenshot, or browser tools.

Identify and fix visual inconsistencies.

Review every major screen for usability, spacing, typography, accessibility, and interaction quality.

Do not consider the application complete merely because the code compiles.

⸻

22. Demo mode and real data

Provide a clearly labeled demo mode with realistic synthetic data.

Allow the complete application experience to be tested without requiring immediate access to a Garmin account or Apple Health records.

Keep synthetic data completely separate from real user data.

Never silently substitute demo data when a real integration fails.

Show explicit connection states and actionable error messages.

⸻

23. Deliverables

Deliver:

* A functional iOS application.
* Backend source code.
* Multi-agent orchestration implementation.
* Apple HealthKit integration.
* Garmin integration adapter.
* Database schema and migrations.
* Interactive onboarding.
* Personalized daily and weekly plans.
* Workout tracking.
* Nutrition tracking.
* AI coaching conversations.
* Recovery analysis.
* Progress dashboards.
* Notification system.
* Demo mode.
* Automated tests.
* Setup documentation.
* Environment variable template.
* Architecture documentation.
* Agent responsibility documentation.
* Privacy and security documentation.
* A list of implemented features.
* A list of remaining limitations and external approval requirements.

Clearly explain how to run the application locally and on a physical iPhone.

Do not claim that unavailable external integrations have been successfully tested.

⸻

24. Final execution instructions

Be ambitious about product quality and pragmatic about implementation.

Make reasonable technical decisions independently.

Ask the user only when a decision materially affects the product, requires credentials, requires external approval, or cannot safely be inferred.

Do not interrupt development for minor design decisions.

Maintain a clear task list and implementation progress.

Use specialized development subagents whenever beneficial.

Review the work of each development agent before integration.

Do not leave critical functionality as placeholder buttons or simulated AI responses.

Prioritize a working end-to-end product over an enormous unfinished feature set.

If a feature requires external credentials, developer approval, or unavailable hardware, implement the supported portions, document the blocker, and continue with the rest of the application.

The final product should feel like an application built by a professional team of engineers, designers, sports scientists, and elite coaches.

Build something that the user will genuinely want to open every morning.

Start now.