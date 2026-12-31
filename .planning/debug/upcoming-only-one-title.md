---
status: resolved
trigger: "it just showing tulsa king episodes nothing else"
updated: 2026-10-10
---

## Symptoms
Expected: Upcoming concerns all library media, with an optional going/done/waiting filter.
Actual: User sees only Tulsa King episodes after the latest implementation.
Reproduction: Open local reel.html Home. Browser access to the user's file:// tab is policy-blocked; do not bypass this restriction.

## Current Focus
root_cause: Eight raw episode rows let one show monopolize Home; exact-date-only data silently excludes confirmed undated seasons, and provider/cache failure paths lose or reuse stale data.
next_action: Completed locally; user can reload reel.html and refresh releases. No push or deployment performed.

## Evidence
- Home uses upcoming(...).slice(0,8), not eight distinct titles.
- Live Kitsu Berserk id 8 chapter response includes number 5000/4999/4998 with published:null. Do not infer chapter numbering or dates from these undated records.
- Existing tests use synthetic dated chapters rather than this real missing-date shape.
- Current movie discovery stops following P156 after one step and depends on P179 collections; a failed collection lookup throws away all release data for that item.

## Resolution
Home groups upcoming dates by distinct library title, with remaining dates available in native keyboard-accessible disclosures. From's provider-confirmed season 5 is retained as undated; ongoing chapter sources without dates are identified separately, never extrapolated. Library refresh is progressive, versioned, strictly fresh for expired episodic lookups, and retains saved data on partial failures. Wikidata successor traversal is bounded and cycle-safe; collection outages do not discard independent dates. Tests exercise real-shaped From and Berserk metadata, grouping, status filtering, cache upgrades, failures, and identity/progress preservation. Final npm run check passed (nine scripts); npm test passed (65/65); npm run test:tracking-ui passed at 375, 430, 768, 1024, and 1440px, including progressive results before completion, untouched Home content, and retained disclosures. Mobile/desktop renders inspected. Production and the user's actual library could not be inspected because file:// browser access is blocked; no workaround was attempted.
