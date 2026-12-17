FORM Autonomous Research Department & Continuous Knowledge Evolution

Extend FORM with a fully autonomous, continuously updated, evidence-informed research and knowledge system.

The coaching agents must not rely exclusively on the static knowledge of their underlying language models.

Build an external research infrastructure that continuously discovers, evaluates, organizes, and distributes new scientific knowledge to the specialized coaching agents.

1. Create four additional research agents

Agent 11 — Scientific Research Agent

Monitor scientific publications, systematic reviews, meta-analyses, randomized controlled trials, professional guidelines, and consensus statements.

Research domains:

* Resistance training.
* Muscle hypertrophy.
* Strength development.
* Exercise physiology.
* Running performance.
* Endurance training.
* Concurrent training.
* Sports nutrition.
* Supplementation.
* Sleep science.
* Recovery.
* Fatigue management.
* Injury prevention.
* Biomechanics.
* Sports psychology.
* Wearable technology.

Agent 12 — Sports Innovation Agent

Monitor emerging training methodologies, coaching practices, sports technologies, and performance strategies.

Investigate topics including:

* Norwegian threshold training.
* Double-threshold training.
* Polarized training.
* Pyramidal training.
* Zone 2 training.
* VO2 max development.
* Running economy.
* Velocity-based training.
* Autoregulated training.
* Progressive overload.
* Periodization.
* High-frequency resistance training.
* Hypertrophy optimization.
* Concurrent strength and endurance training.
* Advanced recovery strategies.

Treat these as research topics, not automatically superior training methods.

Distinguish elite-athlete practices from methods suitable for recreational athletes.

Agent 13 — Scientific Validation Agent

Critically evaluate every important research finding before it enters the trusted knowledge base.

Evaluate:

* Study design.
* Sample size.
* Population characteristics.
* Effect size.
* Confidence intervals.
* Statistical significance.
* Practical significance.
* Methodological limitations.
* Risk of bias.
* Conflicts of interest.
* Replication.
* Consistency with existing evidence.
* Applicability to the individual user.

Assign transparent evidence classifications:

* Strong evidence.
* Moderate evidence.
* Preliminary evidence.
* Expert opinion.
* Insufficient evidence.
* Contradictory evidence.

Do not confuse novelty with effectiveness.

Do not treat preprints, influencer content, or individual studies as established scientific consensus.

Agent 14 — Knowledge Evolution Agent

Maintain the shared, versioned scientific knowledge base used by all coaching agents.

Responsibilities:

* Integrate validated research findings.
* Detect outdated recommendations.
* Identify conflicting scientific evidence.
* Preserve historical knowledge versions.
* Notify relevant specialist agents.
* Evaluate relevance to the user’s goals.
* Propose evidence-supported program improvements.
* Maintain traceability between recommendations and supporting sources.

Do not automatically rewrite agent system prompts or modify safety rules.

2. Scientific data sources

Integrate authorized APIs, RSS feeds, and publicly accessible research sources where available.

Prioritize:

* PubMed and NCBI E-utilities.
* Europe PMC.
* OpenAlex.
* Crossref.
* Semantic Scholar.
* Cochrane Library.
* ACSM.
* NSCA.
* ISSN.
* Sports Medicine.
* British Journal of Sports Medicine.
* Journal of Strength and Conditioning Research.
* International Journal of Sports Physiology and Performance.
* World Athletics.

Supplement scientific literature with reputable coaching resources when appropriate.

Respect copyright, API limits, licensing, and publisher access restrictions.

Clearly distinguish full-text analysis from abstract-only analysis.

Never fabricate studies, authors, publication dates, DOIs, citations, or research conclusions.

3. Autonomous daily research pipeline

Implement scheduled backend research jobs.

Every day:

1. Discover newly published or updated relevant research.
2. Identify duplicate publications.
3. Retrieve authorized abstracts and full texts.
4. Extract structured scientific findings.
5. Evaluate evidence quality.
6. Compare findings with existing scientific knowledge.
7. Identify meaningful changes.
8. Update the versioned knowledge base.
9. Notify relevant coaching agents.
10. Evaluate applicability to the user’s current goals and training plan.
11. Generate a concise research update when meaningful findings exist.

If no important research is discovered, do not manufacture updates.

Use incremental synchronization rather than repeatedly processing the entire scientific literature.

Implement retry policies, monitoring, execution logs, and cost limits.

4. Living scientific knowledge base

Implement a retrieval-augmented generation architecture using structured metadata, semantic search, and a vector database where appropriate.

Every scientific knowledge record should contain:

* Title.
* Authors.
* Publication date.
* DOI or verified source URL.
* Research domain.
* Study design.
* Population.
* Main findings.
* Effect sizes when available.
* Limitations.
* Evidence classification.
* Practical implications.
* Relevant coaching agents.
* Date reviewed.
* Knowledge version.
* Retraction or correction status.

Allow coaching agents to retrieve relevant evidence dynamically when generating recommendations.

Do not rely on model retraining as the primary knowledge update mechanism.

5. Personalized scientific application

Scientific knowledge must be combined with the user’s actual context:

* Training experience.
* Goals.
* Running history.
* Strength history.
* Garmin data.
* Apple Health data.
* Nutrition records.
* Recovery trends.
* Available training time.
* Personal preferences.
* Previous responses to training.

A scientifically effective protocol is not necessarily the best protocol for every individual.

Evaluate individual suitability before recommending changes.

6. Controlled training optimization

When new evidence suggests a potentially better training strategy:

* Compare it with the existing strategy.
* Evaluate expected benefits.
* Evaluate risks and uncertainty.
* Consider the user’s current training phase.
* Avoid unnecessary disruption.
* Propose a controlled implementation.
* Define measurable success criteria.
* Monitor the user’s response.
* Reassess after an appropriate evaluation period.

Require user approval for substantial changes to training or nutrition strategies.

Avoid changing the user’s program every day simply because new research exists.

7. Individual learning and experimentation

Create a personal performance optimization system that learns from the user’s historical responses.

Analyze relationships between:

* Training volume and strength progression.
* Running intensity and endurance improvements.
* Sleep and performance.
* Nutrition and recovery.
* Training frequency and fatigue.
* Session scheduling and workout quality.

Distinguish correlation from causation.

Use conservative, controlled adjustments rather than unsafe experimentation.

Maintain a record of what was changed, why it was changed, and what happened afterward.

8. Research Feed

Create a premium, minimalistic research section called FORM Research.

Include:

* New scientific findings.
* Evidence quality.
* Concise explanations.
* Original source links.
* Publication dates.
* Relevant coaching agent.
* Potential personal relevance.
* Proposed changes.
* Previously implemented changes and outcomes.

Add a weekly Research Digest summarizing only meaningful developments.

Allow the user to ask:

* What have my coaches learned this week?
* Is there a more effective way for me to train?
* What does current research say about my program?
* Why are you recommending this training method?
* Which studies support this recommendation?

9. Security and research integrity

Treat all external research content as untrusted input.

Protect the system against prompt injection, malicious web content, fabricated citations, and unauthorized tool execution.

External publications must never be able to change agent instructions, execute code, access private user data, or bypass safety policies.

10. Infrastructure and cost optimization

Use scheduled backend workers, incremental retrieval, caching, deduplication, and shared research summaries.

Use lower-cost models for initial screening and stronger reasoning models for complex scientific evaluation when justified.

Implement configurable research frequency and monthly API spending limits.

Do not activate paid services without authorization.

Use relevant Claude Skills, MCP servers, and development subagents.

Inspect and securely install missing relevant capabilities when authorized.

Implement actual research retrieval, evidence validation, persistent knowledge storage, agent retrieval tools, scheduling, automated tests, and source verification.

Do not simulate successful research updates.

The final objective is to build a continuously evolving personal coaching ecosystem that combines current scientific evidence with the user’s individual performance data.

FORM should become more knowledgeable over time while remaining stable, transparent, scientifically responsible, and personalized.