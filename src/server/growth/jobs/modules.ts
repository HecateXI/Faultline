/**
 * Job handler registry for the growth runner (src/worker/growth-main.ts).
 *
 * APPEND-ONLY, like src/db/schema.ts: each growth area adds ONE import and ONE array entry for its HandlerModule
 * (see docs/growth/ARCHITECTURE.md, "Ownership map"). Do not edit other areas' lines.
 *
 * A job type without a registered handler is never claimed and never scheduled: work waits honestly in the queue
 * until the area that owns it ships its handler.
 */
import type { HandlerModule } from '../types';

export const HANDLER_MODULES: ReadonlyArray<HandlerModule> = [
  // discovery   -> import { discoveryJobs } from '../discovery/jobs';     (discover, ingest)
  // leads       -> import { leadsJobs } from '../leads/jobs';             (enrich_contacts, request_scan, await_scan, qualify)
  // compliance  -> import { complianceJobs } from '../compliance/jobs';   (evaluate_eligibility, retention)
  // drafting    -> import { draftingJobs } from '../drafting/jobs';       (draft_message, draft_reply, schedule_followups)
  // mail        -> import { mailJobs } from '../mail/jobs';               (send_message, poll_inbox, classify_reply)
  // analytics   -> import { analyticsJobs } from '../analytics/jobs';     (analytics_rollup)
];
