# Founder priorities (binding, 2026-12-10)

Every engineer and agent working on Faultline follows these. They override earlier plans where they conflict.

1. **Scope:** Faultline stays a website diagnostics and continuous-monitoring product. No general-purpose
   business intelligence, CRM, chatbot or SEO features.
2. **Scanner accuracy first.** False positives can seriously damage the brand. When in doubt, do not report,
   or report as "suspected" with careful wording. Outreach may only cite confirmed findings with evidence.
3. **Recurring revenue:** prioritise continuous monitoring (scheduled scans, issue history, change detection,
   alerts, weekly digests) and agency functionality (many client sites, white-label reports, prospect scans),
   so customers have a reason to stay subscribed.
4. **Worldwide acquisition, where legally permitted.** The Growth Engine targets international markets,
   with the **United States and United Kingdom first** (defaults), then other English-speaking markets,
   then others as compliance allows. Not restricted to Belgium or Europe.
5. **Minimal operating cost.** Reuse existing infrastructure (one Postgres, one worker pattern, the existing
   scanner). Prefer free/inexpensive services; every paid service is optional and switchable off. Use
   deterministic logic first and AI only where it clearly adds value, with hard spending limits. Avoid
   unnecessary dependencies.
6. **Automation, eventually cloud-only:** the system must be able to run on a host without the founder's
   laptop (scheduled jobs, queues, retries, health checks), in supervised mode by default.
7. **Security and compliance safeguards stay.** No real emails during development. Nothing is purchased,
   activated or deployed publicly without the founder's approval.
8. **Brand:** "Faultline" is the working name. Do not rename anything without the founder's approval;
   keep the name in `src/lib/brand.ts`.
9. **Complete and reliable beats more features.** Finish, test and harden what exists before adding new things.
