# Research pipeline (planned, not built)

Spec: master prompt §47–§53 and `docs/specs/04`. The Coaches → Research screen says plainly that this is not running yet.

## Plan
1. **Schedule:** a second Supabase Cron job (daily) calling a new `/cron/research` route with the same Vault bearer. The cron infrastructure exists (`form-sync`).
2. **Discover:** PubMed E-utilities, Europe PMC, OpenAlex, Crossref (free, no keys), fixed topic queries per domain. Incremental by date.
3. **Deduplicate** by DOI, then PMID, then normalized title.
4. **Screen** titles/abstracts with a cheap model; **evaluate** survivors with a stronger model into a Zod schema: design, population, effect sizes, limitations, evidence class (strong / moderate / preliminary / expert opinion / insufficient / contradictory).
5. **Verify** every DOI against Crossref before storing. No citation without a verified DOI or PMID.
6. **Store** in versioned `knowledge_items` (title, authors, date, DOI, domain, findings, evidence class, implications, roles, review date, version, retraction status).
7. **Retrieve** for coaches by domain and recency. External text is untrusted data: it never changes prompts, tools or safety rules.
8. **Show** only meaningful items, weekly, in Coaches → Research.

## Needs before building
- An AI key (`ANTHROPIC_API_KEY`) and a monthly budget (`canUse()` / `recordUsage()` already exist).
- Approval of the spend.
