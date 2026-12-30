# RR AI-Tag Audit + "Status attacker" Role Rename — Design

Date: 2026-12-29
Branch: `feature/rr-aitags-audit-and-role-rename`

## Problem

Trainer Bug Catcher Sammy's Volbeat is classified as "Setup status sweeper" despite
having an all-damaging moveset. Root cause: the move **Flash** is a Status move in
vanilla Pokémon but Radical Red changed it to a damaging Electric Special move. The
live `moves` database already reflects this (`flash.category === "Special"`), but its
`aiTags` still carry the vanilla-era `statusMove` tag. The role engine
(`assignSinglesRole`) sees `hasStatusMove === true` and routes a 3+ attack mon into
"Setup status sweeper" instead of "Pure attacker".

Two pieces of work follow from this:

1. **Rename** the singles role "Setup status sweeper" to "Status attacker".
2. **Audit and correct** the move `aiTags` so they are consistent with each move's
   actual Radical Red data, systematically — not just Flash.

## Scope

- In scope: the role rename; a reusable tag-validation script; correcting
  `moveAiTags.json`; applying corrections to the live DB + seed mirror; the
  `DATA_VERSION` bump and backend redeploy.
- Out of scope: adding brand-new tags to moves that currently have none (the audit
  validates existing tags against move data; it does not attempt to infer missing
  tags), and any change to the role-scoring tables beyond the rename.

## Part 1 — Role rename (frontend only, no data/deploy)

The literal `"Setup status sweeper"` is used in exactly three files. The UI renders
the value returned by `assignSinglesRole` directly, so renaming the literal updates
the displayed pill automatically — no label map needed.

Files and changes:
- `Frontend/lib/battle/roleScoreTables.ts`
  - `SinglesRole` union member (line 12): `"Setup status sweeper"` → `"Status attacker"`
  - `SINGLES_ROLE_SCORES` key (line 76): same rename
- `Frontend/lib/battle/aiRoles.ts`
  - `assignSinglesRole` return value (line 101): same rename
- `Frontend/lib/battle/aiRoles.test.ts`
  - three expectations (lines 53, 54, 148): same rename

Casing is sentence case ("Status attacker") to match the existing roles
("Pure attacker", "Setup stats sweeper").

Verification: `vitest run` on the battle suite + `tsc` typecheck. No backend or data
changes; nothing to deploy.

## Part 2 — Systematic AI-tag audit + fix

### Data facts (from the live `Radical-Red-Database.moves` document)

- One document, keyed by normalized move id (`flash`, `thunderbolt`, …), 960 moves.
- 270 moves carry `aiTags`. The 34 known tags match `applyMoveAiTags.js` `KNOWN_TAGS`.
- Relevant move fields observed:
  - `category`: "Physical" | "Special" | "Status"
  - `status`: primary status inflicted — "tox" | "brn" | "slp" | "par" | "frz" | "psn"
  - `secondary`: `{ chance, status, boosts, self: { boosts } }`
  - `self`: `{ boosts, volatileStatus }`
  - `boosts`: top-level stat changes for Status setup moves (e.g. Swords Dance `{atk:2}`)
  - `selfSwitch`: `true` | "copyvolatile" (pivot / Baton Pass)
  - `volatileStatus`: "partiallytrapped" | "protect" | "taunt" | …
  - `sideCondition`: "stealthrock" | "spikes" | "lightscreen" | "reflect" | …
  - `heal` / `flags.heal`: recovery moves

Note a data quirk: Flash's secondary uses `boosts: { att: -1 }` (not `atk`); the
validator must not depend on canonical stat keys where a tolerant check will do.

### Validation script: `Backend/scripts/auditMoveAiTags.js`

A read-only, committed companion to `applyMoveAiTags.js`. It loads
`game-data/seed/moveAiTags.json` and the live `moves` document, then for each
`(moveId, tags)` validates every tag against the move's RR fields and prints a report
of unsupported tags. It writes nothing.

Per-tag validation rules (a tag is **flagged** when its move fails the predicate):

| Tag | Supported when |
|---|---|
| `statusMove` | `category === "Status"` |
| `toxic` | `status === "tox"` or `secondary.status === "tox"` |
| `willOWisp` | `status === "brn"` or `secondary.status === "brn"` |
| `sleep` | `status === "slp"` or `secondary.status === "slp"` or name is a Yawn-type sleep inducer |
| `speedDrop` | lowers target Speed with ≥50% chance (`secondary.boosts.spe < 0 && chance >= 50`, or a Status move whose `boosts.spe < 0`) |
| `statBoost` | guaranteed self-boost: Status `boosts` on self, or `self.boosts`, or `secondary.self.boosts` with `chance === 100` |
| `offensiveBoost` | boosts an offensive stat (atk/spa) on self (same shape as `statBoost`, offensive stat only) |
| `recovery` | `heal` present or `flags.heal === 1` or `self.volatileStatus === "roost"` |
| `trapping` | `volatileStatus === "partiallytrapped"` or a trap-on-switch effect |
| `pivot` | `selfSwitch` is truthy |
| `batonPass` | `selfSwitch === "copyvolatile"` (identity: Baton Pass) |
| `entryHazard` / `stealthRock` | `sideCondition` is a hazard (`stealthrock`/`spikes`/`toxicspikes`/`stickyweb`) |
| `screens` / `auroraVeil` | `sideCondition` is `lightscreen`/`reflect`/`auroraveil` |
| `taunt` | `volatileStatus === "taunt"` |
| `protect` / `wideQuickGuard` | `volatileStatus` is a protect-family status |
| `forceSwitch` | `forceSwitch` effect present |
| `cleric`, `haze`, `clearSmog`, `trickRoom`, `tailwind`, `weather`, `redirection`, `healPartner`, `helpingHand`, `raisePartnerStats`, `safeguardMistLuckyChant`, `fakeOut`, `pursuit`, `smackDown`, `counter` | identity-based (validated by move id / known set); these are RR-invariant unless a move was renamed or removed |

The predicates are finalized against DB samples during implementation; the table is
the intended semantics, and identity-based tags are validated against a small
move-id map so the script stays honest rather than rubber-stamping them.

### Known result of the audit (category dimension already run)

- `flash`: `statusMove` on a `Special` move → **flagged**. Correction: remove the
  `flash` entry from `moveAiTags.json` entirely. Flash is a plain damaging move with
  a 50%-chance Attack drop, and no existing tag represents an attack-drop, so it
  should carry no tag. Result: Volbeat → "Pure attacker".
- The other 15 category-level flags are legitimate and must NOT be changed
  (`statBoost` on attacks like Charge Beam / Power-Up Punch / Rapid Spin, `clearSmog`
  on Clear Smog, `healPartner` on Pollen Puff). The effect-level validator above is
  designed to clear these rather than flag them.
- The 3 Status moves carrying `pivot` (Teleport, Parting Shot, Chilly Reception) are
  correct and already guarded by an `isAttack` check in the role engine.

The effect-level audit may surface additional flags beyond the category pass; each is
reviewed with the user before any correction is written.

### Apply + deploy pipeline (existing mechanism)

1. Edit `game-data/seed/moveAiTags.json` with the approved corrections.
2. Dry-run `node scripts/applyMoveAiTags.js` → confirm the planned set/unset.
3. `node scripts/applyMoveAiTags.js --apply --seed` → writes the live `moves`
   document and the `moves.json` seed mirror. **(production DB write — explicit
   go-ahead required)**
4. Bump `DATA_VERSION` in Vercel Production and redeploy the backend so clients
   refetch reference data (the frontend caches moves keyed by `DATA_VERSION`).
   **(production deploy — explicit go-ahead required)**
5. Re-run `node scripts/auditMoveAiTags.js` → expect clean. Spot-check Volbeat.

## Production gating

All branch work — the rename, the audit script, and the `moveAiTags.json`
corrections — is prepared and reviewed on the feature branch first. The three steps
that touch production (the `--apply` DB write, the `DATA_VERSION` bump, the redeploy)
run only on the user's explicit command. Nothing merges to `main` without the user's
word.

## Testing

- Part 1: battle unit tests updated to the new role name; typecheck passes.
- Part 2: `auditMoveAiTags.js` is read-only and self-verifying (re-run after apply
  shows clean). A small unit test for the validator's per-tag predicates using a few
  fixture moves (Flash, Toxic, Charge Beam, Icy Wind, U-turn) guards against
  regressions. Volbeat is spot-checked in the running app after the data update.

## Risks / trade-offs

- The effect-level predicates are heuristic; identity-based tags are validated against
  a move-id map to avoid false "all clear". Any ambiguous flag is a user decision, not
  an auto-fix.
- Correcting the live DB without the `DATA_VERSION` bump would leave cached clients on
  stale tags; the deploy step is mandatory and explicitly gated.
- Seed `moves.json` has drifted from the DB on fields beyond `aiTags` (e.g. Flash
  `category`); this design only reconciles `aiTags` via `--seed`. Broader seed
  reconciliation is out of scope.
