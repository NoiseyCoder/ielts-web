# Agent Workflow Contract

## Routing

Choose one model from the task class before assigning work; keep one owner accountable for the result.

| Work class | Route | Expected output |
|---|---|---|
| Spec drafting, acceptance criteria, CRUD handlers/forms | `mimo` or `deepseek flash` | Small, contract-following edits; no architectural invention. |
| Architecture, cross-feature design, backend/frontend integration | `ergo`, `gemma`, or `github-copilot auto` | Resolve dependencies, contracts and edge cases before implementation. |
| Screenshot critique | `nemotron-vl` | Report visible defects against the design system and target viewport; no code edits. |

The orchestrator picks an available model in the listed class, records the choice in task notes, and keeps one reviewer for integration.

## Assignment packet

- State one outcome in user-visible terms and link it to a rubric row or approved spec criterion.
- Name the model route, worker, reviewer, and single accountable integrator.
- List owned paths explicitly; mark shared paths as integrator-only.
- Quote exact contract headings needed, including request/response or event names.
- Include acceptance checks, target viewport, and relevant failure states.
- Name dependencies and the wave that must finish before this task starts.
- Set the expected handoff evidence: changed paths, tests, build, screenshot and blockers.
- The orchestrator resolves ambiguity before assignment; workers do not infer new scope.

## File ownership and context

- Assign exactly one writer per file for the duration of a task; record owner and file list before work starts.
- A task touching shared files gets one designated integrator. Other workers return a patch proposal; they do not edit the shared file.
- Do not let parallel tasks overlap files. Split by file boundary or serialize the work before dispatch.
- Give each worker only: the assigned spec, files it owns, and exact named sections of shared contracts it needs.
- Contract excerpts are limited to relevant headings in `03-architecture.md`, `04-data-model.md`, and `05-api-graphql.md`; request a specific heading, not a whole spec pack.
- No broad repository survey, sibling-spec reading, or unrelated-file edits. If a missing fact blocks work, ask the orchestrator for the smallest additional excerpt.
- Return a handoff containing changed paths, contract decisions, tests run, screenshot path, and unresolved blockers.

## Wave order

1. **Contract lock:** confirm task acceptance criteria, relevant spec/contract sections, file ownership and dependencies; update `.lean/state.md`.
2. **Foundation:** complete shared schema, API types, route/shell and design primitives; each shared file has a single named owner.
3. **Backend vertical slices:** auth/verification, data/API, then storage and report services; verify persistence and error states.
4. **Frontend feature slices:** implement route-level features against locked API contracts; independent slices may run in parallel only on disjoint files.
5. **Integration:** connect realtime, ratings, pagination, maps, media, ML, AI, report and PWA; one integrator resolves cross-slice changes.
6. **Defense QA:** run all 23 matrix items at 390×844 and the 360px check; critique screenshots, fix failures, rerun affected gates.
7. **Release evidence:** confirm CI workflow, production build and demo recovery notes; update `.lean/state.md` and hand off.

Do not start a later wave while its named dependency or contract is unresolved.

## Definition of done — every task

A task is done only when all four evidence items are attached to its handoff:

1. **Typecheck:** repository typecheck completes with no new errors.
2. **Test:** relevant tests pass; add or update coverage for changed behavior and report the exact command/result.
3. **Build:** production build completes successfully after the final edit.
4. **Screenshot:** capture the integrated route/state at the target viewport; for non-visual work capture the consuming screen or relevant diagnostic view and state what it proves.

Also confirm acceptance criteria against the assigned spec, no unowned files changed, errors have user-facing recovery, and known gaps are stated rather than marked complete.

## Integration review gate

- The integrator checks each handoff against the exact contract before merging it into the shared branch.
- Re-run typecheck, relevant tests and production build after combining slices; task-level green results do not replace integration verification.
- Check browser console/network errors for the demonstrated flow and confirm empty, loading, error and offline states where applicable.
- Review the screenshot for clipping, stale data, loading shift, keyboard focus and the required Ink & Marigold treatment.
- Verify realtime mutations persist before broadcast and both clients reconcile to the same final count/state.
- Verify pagination URL state and back/forward navigation after integration.
- Record regressions and missing evidence in `.lean/state.md`; assign a single owner and next action.
- Only the integrator marks the wave accepted, with all four done-evidence items attached.

## Commit and state discipline

- Commit format: `<type>(<scope>): <imperative summary>`; examples: `feat(auth): verify phone code`, `test(feed): cover page navigation`, `docs(qa): add defense matrix`.
- Use one focused commit per completed task; include only owned, reviewed paths. Never commit screenshots containing credentials, OTPs or personal data.
- `.lean/state.md` cadence: update at wave start with goal/owner/paths; after every contract decision or blocker; at each wave end with verified changes and test evidence; before handoff with remaining work and next action.
- Keep state actionable: current task, decisions, changed paths, verification evidence, blockers, next step. Replace stale plans instead of appending a work diary.
- The orchestrator checks the state before assigning the next wave and after integration; do not report completion while state lists unresolved blockers.
