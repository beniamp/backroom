# Learning workflow changes

Branch: improve-learning-workflows. No hosted migrations, deployment or merge.

## Database rollout

Apply both 20261206120000_learning_workflows.sql and 20261206121000_practice_undo.sql before using this branch. These additive migrations preserve the subject/topic/card hierarchy and restore due-only review. Historical rows created by the old combined review mode cannot be reliably classified as practice; they remain scheduled history.

## Behavior

Today counts active cards through active parents using the profile timezone. Library and session loads paginate beyond the API row limit. Review due selects only cards due on or before that local date. Practice writes only practice_logs. Undo retains activity rows with an undone timestamp; statistics exclude those rows. Undo of a scheduled grade rejects subsequent card changes rather than overwriting them.

Sessions retain a queue snapshot, progress, pause, last undo reference and pending request/result in localStorage, scoped to user and mode/topic. A request is persisted before transmission and reused after an uncertain response. Recovery is browser-local, not cross-device. A card edited or archived during a session must be skipped or loaded in a new session. Browser storage must be available; discarding corrupted storage starts a new session.

Reminders are independent records. The entered wall time is interpreted in the selected IANA timezone by PostgreSQL. Complete and snooze update only the reminder; snooze adds one hour from the current instant. Reminders appear on Today and after session completion. There is no background notification delivery, natural-language date parsing or service worker. The form accepts a title such as ?Revisit conductors and insulators? with a separate date/time. Pending reminders are listed up to 100 at a time.

## Validation

Run npm run lint, npm run test:unit, npm run build and npx supabase test db. Database tests are transactional and roll back fixtures. Workflow tests cover five due cards out of twenty, future-card practice isolation, duplicate retries, undo replay, restored schedules and reminder isolation. Session tests cover restoring a stable queue and pending request despite a changed server queue, and corrupt progress rejection.
