# RR AI-Tag Audit + "Status attacker" Role Rename Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the singles role "Setup status sweeper" to "Status attacker", and add a reusable validator that flags move `aiTags` inconsistent with Radical Red move data, then correct the tags (starting with Flash) and apply them to the live DB.

**Architecture:** Part 1 is a pure frontend literal rename across three files. Part 2 adds a read-only Node validator (`auditMoveAiTags.js`) with pure, unit-tested per-tag predicates, runs it against the live `Radical-Red-Database.moves` document, corrects `moveAiTags.json`, and applies via the existing `applyMoveAiTags.js`. Production DB writes and the deploy are explicitly gated.

**Tech Stack:** TypeScript + Vitest (Frontend), Node CommonJS + Jest + MongoDB driver (Backend), MongoDB Atlas, Vercel.

**Branch:** `feature/rr-aitags-audit-and-role-rename` (already created).

**Spec:** `docs/superpowers/specs/2026-12-29-rr-aitags-and-role-rename-design.md`

---

## Part 1 — Role rename

### Task 1: Rename "Setup status sweeper" → "Status attacker"

**Files:**
- Modify: `Frontend/lib/battle/aiRoles.test.ts:53,54,148`
- Modify: `Frontend/lib/battle/roleScoreTables.ts:12,76`
- Modify: `Frontend/lib/battle/aiRoles.ts:101`

- [ ] **Step 1: Update the test expectations to the new name**

In `Frontend/lib/battle/aiRoles.test.ts`, change the three occurrences of the string
`"Setup status sweeper"` to `"Status attacker"`:

- line 53: `).toBe("Status attacker")`
- line 54: `).toBe("Status attacker")`
- line 148: `singlesRoleScoreLines(toxicUser, "Status attacker", context({ opposingActives: [yourActive] }))?.map(line => line.label) ?? []`

- [ ] **Step 2: Run the battle tests to verify they fail**

Run: `cd Frontend; npx vitest run lib/battle/aiRoles.test.ts`
Expected: FAIL — `assignSinglesRole` still returns `"Setup status sweeper"`, so the
`.toBe("Status attacker")` assertions fail.

- [ ] **Step 3: Rename the literal in the role score tables**

In `Frontend/lib/battle/roleScoreTables.ts`:
- line 12, change the union member:
  ```ts
    | "Pure attacker" | "Setup stats sweeper" | "Status attacker" | "Stall" | "Baton Pass support"
  ```
- line 76, change the `SINGLES_ROLE_SCORES` key:
  ```ts
    "Status attacker": {
  ```

- [ ] **Step 4: Rename the return value in the role assignment**

In `Frontend/lib/battle/aiRoles.ts`, line 101:
```ts
  if (attacks >= 2 && (hasStatusMove || (attacks === 2 && isStatusRoarOrWhirlwind(facts)))) return "Status attacker"
```

- [ ] **Step 5: Run the battle tests and typecheck to verify they pass**

Run: `cd Frontend; npx vitest run lib/battle/aiRoles.test.ts`
Expected: PASS

Run: `cd Frontend; npx tsc --noEmit`
Expected: no errors (no stray `"Setup status sweeper"` references remain).

- [ ] **Step 6: Commit**

```bash
git add Frontend/lib/battle/aiRoles.ts Frontend/lib/battle/roleScoreTables.ts Frontend/lib/battle/aiRoles.test.ts
git commit -m "refactor: rename singles role 'Setup status sweeper' to 'Status attacker'"
```

---

## Part 2 — AI-tag audit + fix

### Task 2: Pure tag-validation predicates with unit tests

**Files:**
- Create: `Backend/scripts/auditMoveAiTags.js`
- Test: `Backend/__tests__/unit/scripts/auditMoveAiTags.test.js`

- [ ] **Step 1: Write the failing test**

Create `Backend/__tests__/unit/scripts/auditMoveAiTags.test.js`:
```js
const { unsupportedTags } = require('../../../scripts/auditMoveAiTags');

describe('unsupportedTags', () => {
  test('flags statusMove on a damaging move (Flash)', () => {
    const flash = { category: 'Special', secondary: { chance: 50, boosts: { att: -1 } } };
    expect(unsupportedTags(flash, ['statusMove'])).toEqual(['statusMove']);
  });

  test('accepts statusMove and toxic on a Status move that badly poisons (Toxic)', () => {
    const toxic = { category: 'Status', status: 'tox' };
    expect(unsupportedTags(toxic, ['statusMove', 'toxic'])).toEqual([]);
  });

  test('accepts statBoost/offensiveBoost on a guaranteed self-boosting attack (Charge Beam)', () => {
    const chargeBeam = { category: 'Special', secondary: { chance: 100, self: { boosts: { spa: 1 } } } };
    expect(unsupportedTags(chargeBeam, ['statBoost', 'offensiveBoost'])).toEqual([]);
  });

  test('accepts speedDrop on a 100%-chance speed-lowering attack (Icy Wind)', () => {
    const icyWind = { category: 'Special', secondary: { chance: 100, boosts: { spe: -1 } } };
    expect(unsupportedTags(icyWind, ['speedDrop'])).toEqual([]);
  });

  test('accepts pivot on a self-switching attack (U-turn)', () => {
    const uTurn = { category: 'Physical', selfSwitch: true };
    expect(unsupportedTags(uTurn, ['pivot'])).toEqual([]);
  });

  test('accepts recovery on a healing status move (Roost)', () => {
    const roost = { category: 'Status', heal: [1, 2], self: { volatileStatus: 'roost' } };
    expect(unsupportedTags(roost, ['recovery'])).toEqual([]);
  });

  test('passes identity-based tags that have no data predicate (Fake Out)', () => {
    const fakeOut = { category: 'Physical' };
    expect(unsupportedTags(fakeOut, ['fakeOut'])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd Backend; npx jest __tests__/unit/scripts/auditMoveAiTags.test.js`
Expected: FAIL — `Cannot find module '../../../scripts/auditMoveAiTags'`.

- [ ] **Step 3: Write the validator module**

Create `Backend/scripts/auditMoveAiTags.js`:
```js
const fs = require('fs');
const path = require('path');

const MOVE_AI_TAGS_PATH = path.join(__dirname, '..', 'game-data', 'seed', 'moveAiTags.json');

const positiveBoost = (boosts, offensiveOnly) => {
  if (!boosts || typeof boosts !== 'object') return false;
  const offensive = new Set(['atk', 'spa']);
  return Object.entries(boosts).some(([stat, value]) => value > 0 && (!offensiveOnly || offensive.has(stat)));
};

const guaranteedSelfBoost = (move, offensiveOnly) => {
  if (move.category === 'Status' && positiveBoost(move.boosts, offensiveOnly)) return true;
  if (move.self && positiveBoost(move.self.boosts, offensiveOnly)) return true;
  if (move.secondary && move.secondary.chance === 100 && move.secondary.self && positiveBoost(move.secondary.self.boosts, offensiveOnly)) return true;
  return false;
};

const lowersTargetSpeed = (move) => {
  if (move.secondary && (move.secondary.chance || 0) >= 50 && move.secondary.boosts && move.secondary.boosts.spe < 0) return true;
  if (move.category === 'Status' && move.boosts && move.boosts.spe < 0) return true;
  return false;
};

const inflicts = (move, status) => move.status === status || (move.secondary && move.secondary.status === status);

const PROTECT_STATES = new Set(['protect', 'banefulbunker', 'spikyshield', 'kingsshield', 'obstruct', 'silktrap', 'burningbulwark']);
const HAZARD_CONDITIONS = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb']);
const SCREEN_CONDITIONS = new Set(['lightscreen', 'reflect', 'auroraveil']);

// Tags whose correctness is detectable from move data. A predicate returns true when the
// move's RR data supports the tag. Tags not listed here are identity-based (specific named
// moves RR does not fundamentally change) and are always accepted.
const TAG_PREDICATES = {
  statusMove: (move) => move.category === 'Status',
  toxic: (move) => inflicts(move, 'tox'),
  willOWisp: (move) => inflicts(move, 'brn'),
  sleep: (move) => inflicts(move, 'slp'),
  speedDrop: (move) => lowersTargetSpeed(move),
  statBoost: (move) => guaranteedSelfBoost(move, false),
  offensiveBoost: (move) => guaranteedSelfBoost(move, true),
  recovery: (move) => move.heal != null || (move.flags && move.flags.heal === 1) || (move.self && move.self.volatileStatus === 'roost'),
  trapping: (move) => move.volatileStatus === 'partiallytrapped',
  pivot: (move) => Boolean(move.selfSwitch),
  taunt: (move) => move.volatileStatus === 'taunt',
  protect: (move) => PROTECT_STATES.has(move.volatileStatus),
  entryHazard: (move) => HAZARD_CONDITIONS.has(move.sideCondition),
  stealthRock: (move) => move.sideCondition === 'stealthrock',
  screens: (move) => SCREEN_CONDITIONS.has(move.sideCondition),
  auroraVeil: (move) => move.sideCondition === 'auroraveil',
};

const unsupportedTags = (move, tags) =>
  tags.filter((tag) => TAG_PREDICATES[tag] && !TAG_PREDICATES[tag](move));

const run = async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const mongodb = require('mongodb');
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set');
    process.exit(1);
  }
  const tagsById = JSON.parse(fs.readFileSync(MOVE_AI_TAGS_PATH, 'utf8'));
  const client = new mongodb.MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const movesDoc = await client.db(process.env.MONGODB_DB || 'Radical-Red-Database').collection('moves').findOne({});
    if (!movesDoc) throw new Error('moves has no document');

    const findings = [];
    for (const [moveId, tags] of Object.entries(tagsById)) {
      const move = movesDoc[moveId];
      if (!move || typeof move !== 'object') {
        findings.push(`${moveId}: not found in moves document`);
        continue;
      }
      const bad = unsupportedTags(move, tags);
      if (bad.length) findings.push(`${moveId} [${move.category}]: unsupported ${bad.join(', ')}`);
    }

    if (findings.length === 0) {
      console.log('All aiTags are consistent with move data.');
    } else {
      console.log(`${findings.length} move(s) with unsupported tags:`);
      findings.forEach((finding) => console.log(`  - ${finding}`));
    }
  } finally {
    await client.close();
  }
};

if (require.main === module) {
  run().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { unsupportedTags, TAG_PREDICATES };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd Backend; npx jest __tests__/unit/scripts/auditMoveAiTags.test.js`
Expected: PASS (7 passing).

- [ ] **Step 5: Commit**

```bash
git add Backend/scripts/auditMoveAiTags.js Backend/__tests__/unit/scripts/auditMoveAiTags.test.js
git commit -m "feat: add read-only move aiTag validator against RR move data"
```

### Task 3: Run the audit against the live DB and agree corrections

**Files:** none (read-only investigation)

- [ ] **Step 1: Run the audit**

Run: `cd Backend; node scripts/auditMoveAiTags.js`
Expected: a list of moves whose tags are unsupported by RR data. `flash [Special]:
unsupported statusMove` must appear. Capture the full list.

- [ ] **Step 2: Review each finding with the user**

For every flagged move, decide the correction: remove the unsupported tag, remove the
move's entry entirely (if no tag fits), or keep it (and extend a predicate if the
validator is wrong). Record the decisions. Flash's decision is already made: remove
its entry (a damaging move with a 50%-chance Attack drop has no fitting tag).

### Task 4: Apply corrections to the tag file and dry-run

**Files:**
- Modify: `Backend/game-data/seed/moveAiTags.json`

- [ ] **Step 1: Remove Flash's entry (and any other agreed corrections)**

In `Backend/game-data/seed/moveAiTags.json`, delete the `flash` block:
```json
  "flash": [
    "statusMove"
  ],
```
Apply any other corrections agreed in Task 3 the same way.

- [ ] **Step 2: Dry-run the apply script to confirm the plan**

Run: `cd Backend; node scripts/applyMoveAiTags.js`
Expected: output shows `aiTags to remove: 1` (for `flash.aiTags`) plus any other agreed
changes, and `0 problem(s)`.

- [ ] **Step 3: Re-run the audit to confirm the file is now clean**

Note: the audit reads the DB, not the file, so `flash` will still show until Task 5
applies. Instead confirm the correction by re-running the dry-run and checking the
removal count. (The clean audit happens in Task 6 after `--apply`.)

- [ ] **Step 4: Commit the tag-file correction**

```bash
git add Backend/game-data/seed/moveAiTags.json
git commit -m "fix: drop stale statusMove tag from Flash (damaging move in RR)"
```

### Task 5: Apply to the live DB + seed mirror — GATED (production DB write)

**Files:**
- Modify (via script): live `moves` document; `Backend/game-data/seed/moves.json`

- [ ] **Step 1: Confirm explicit go-ahead from the user for the production DB write.**

- [ ] **Step 2: Apply**

Run: `cd Backend; node scripts/applyMoveAiTags.js --apply --seed`
Expected: `Wrote aiTags (matched=1, modified=1)` and `Seed moves.json updated`.

- [ ] **Step 3: Commit the regenerated seed mirror**

```bash
git add Backend/game-data/seed/moves.json
git commit -m "chore: regenerate moves.json seed mirror after Flash tag removal"
```

### Task 6: DATA_VERSION bump + redeploy — GATED (production deploy)

**Files:** none in-repo (Vercel env + redeploy)

- [ ] **Step 1: Confirm explicit go-ahead from the user for the deploy.**

- [ ] **Step 2: Bump `DATA_VERSION`**

Increment `DATA_VERSION` in the backend's Vercel Production environment (e.g. `v1` →
`v2`) so clients invalidate their cached reference data.

- [ ] **Step 3: Redeploy the backend** so `getVersion` serves the new value.

- [ ] **Step 4: Verify the live audit is clean**

Run: `cd Backend; node scripts/auditMoveAiTags.js`
Expected: `All aiTags are consistent with move data.`

- [ ] **Step 5: Spot-check Volbeat**

In the running app, open Bug Catcher Sammy's Volbeat and confirm the role pill now
reads "Pure attacker" (no longer "Status attacker"/"Setup status sweeper").

### Task 7: Finish the branch

- [ ] **Step 1: Run the full affected test suites**

Run: `cd Frontend; npx vitest run lib/battle`
Expected: PASS

Run: `cd Backend; npm test`
Expected: PASS

- [ ] **Step 2: Report completion and await merge instruction**

Do not merge to `main`. Summarize the branch state and wait for an explicit merge
command.

---

## Self-Review

- **Spec coverage:** Rename (Task 1) ✓; validator script (Task 2) ✓; run audit +
  agree corrections (Task 3) ✓; correct `moveAiTags.json` (Task 4) ✓; apply to DB +
  seed (Task 5, gated) ✓; `DATA_VERSION` + redeploy (Task 6, gated) ✓; re-audit +
  Volbeat spot-check (Task 6) ✓; tests (Tasks 1, 2, 7) ✓. No gaps.
- **Placeholder scan:** no TBD/TODO; all code steps show complete code; corrections
  beyond Flash are intentionally user-decided in Task 3 (a review gate, not a
  placeholder).
- **Type consistency:** `unsupportedTags(move, tags)` and `TAG_PREDICATES` names are
  consistent between the module (Task 2 Step 3) and the test (Task 2 Step 1); the run
  step reuses `unsupportedTags`. Role literal `"Status attacker"` is identical across
  all three renamed files.
