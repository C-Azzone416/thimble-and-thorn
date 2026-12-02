# Decisions

A short running list of decisions, so they can be revisited. Newest first. "Owner" means Caroline; "orchestrator" means the planning agent (bold-badger).

| Date | Decision | Why | Who | Revisit when |
| --- | --- | --- | --- | --- |
| 2026-12-02 | Balance nudge for 0.2.0: Glint health 24 → 21; greedy bot wins 59/120 (49.2%) → 63/120 (52.5%). | Owner asked to land inside 50–60% before her playtest | Owner | After the owner’s playtest |
| 2026-12-02 | Card art (#1) waits until fights feel right. Then a small Claude-drawn style test of a few cards. The owner or an artist may supply paintings instead. | Art is costly to redo while the cards still change. | Owner | Burrow and balance have settled |
| 2026-12-02 | Branch protection is kept by agreement: no GitHub Pro, and the repo stays private. The orchestrator checks CI and approvals on the exact head by hand before every merge. | GitHub won't enforce protection on private repos on the free plan. | Owner | The repo goes public or moves to a paid plan |
| 2026-12-02 | Balance target: the greedy test bot wins 50–60% of runs. The first pass (#14) heals Burdock 1 after each won non-boss fight, for 66/120. Burrow then brought it to 59/120. | A thoughtful player should beat the greedy bot comfortably. | Owner confirmed the orchestrator's proposal | After the owner's playtest |
| 2026-12-02 | Dropped the goal that Glint causes no more than 60% of losses. After the heal, every bot loss is at Glint. | With only three fights before the boss, the boss being the main threat is reasonable. | Orchestrator | Playtest feedback, or when The Wildwood (#4) adds more fights |
| 2026-12-02 | Burrow design: a creature tucked under an ally in the same row can't be hit or strike, doesn't count for Den, and is skipped by tricks. It comes out into the host's spot at full health when the host is knocked out, moves with the host on Scurry, and one fits per host. Delve has it. | Simple rules that keep card counting safe. | Orchestrator | Before release: flatten the saved shape (#20) |
| 2026-12-02 | While GitHub's Actions/Webhooks incident lasts, CI is run by manual dispatch on the exact PR head. The branch must sit on the develop tip so the run matches the merge result. | PR and push events weren't triggering runs. | Orchestrator | The incident is resolved |
| 2026-12-02 | On phones the map scrolls sideways inside its own frame instead of shrinking. Labels are at least 12px and tap targets at least 44px. | A shrunk map was unreadable and too small to tap. | Orchestrator (from design review) | A vertical phone map is designed |
| 2026-12-02 | Combat playback shows only numbers the log states. Steps with no number in the log show no number. | The screen must never disagree with the log. | Orchestrator (from QA) | |
| 2026-12-02 | Codex is the default for development, QA and judging. Claude is for design or visual judgement and cross-model review of risky changes. | Codex credits are plentiful, and the Claude limit is often hit. | Owner | Usage limits change |
