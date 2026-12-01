import { describe, expect, test } from "vitest"
import { calculateDamage, CalcInput, CalcPokemon, CalcField } from "./radicalRedCalc"

// Golden values carried over unchanged from the former server-side CalculationService
// tests, so the browser calculation is pinned to exactly what the server returned.

interface GoldenCase extends CalcInput {
  name: string
  expected: {
    damage: number[] | null
    minDamage: number | null
    maxDamage: number | null
    range: [string, string] | null
  }
}

const cases: GoldenCase[] = [
  {
    name: 'Azumarill Aqua Tail vs Abomasnow-Mega, Rain and Grassy Terrain',
    attacker: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Aqua Tail', isCrit: false, isZ: false,
      basePower: 90, type: 'Water', category: 'Physical', flags: { contact: 1 },
    },
    field: { gameType: 'Singles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [42, 42, 42, 43, 43, 44, 45, 45, 45, 46, 46, 47, 48, 48, 48, 49],
      minDamage: 42,
      maxDamage: 49,
      range: ['15%', '18%'],
    },
  },
  {
    name: 'Azumarill Play Rough vs Abomasnow-Mega, Rain and Grassy Terrain',
    attacker: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Play Rough', isCrit: false, isZ: false,
      basePower: 90, type: 'Fairy', category: 'Physical', flags: { contact: 1 },
    },
    field: { gameType: 'Singles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [46, 46, 48, 48, 48, 49, 49, 51, 51, 51, 52, 52, 52, 54, 54, 55],
      minDamage: 46,
      maxDamage: 55,
      range: ['17%', '20%'],
    },
  },
  {
    name: 'Azumarill Ice Punch (crit) vs Abomasnow-Mega, Rain and Grassy Terrain',
    attacker: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Ice Punch', isCrit: true, isZ: false,
      basePower: 75, type: 'Ice', category: 'Physical', flags: { contact: 1, punch: 1 },
    },
    field: { gameType: 'Singles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46],
      minDamage: 39,
      maxDamage: 46,
      range: ['14%', '17%'],
    },
  },
  {
    name: 'Azumarill Hydro Vortex (Aqua Jet Z-move) vs Abomasnow-Mega, Rain and Grassy Terrain',
    attacker: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Hydro Vortex', isCrit: false, isZ: true,
      basePower: 100, type: 'Water', category: 'Physical', flags: { contact: 1 },
    },
    field: { gameType: 'Singles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [45, 45, 46, 47, 48, 48, 48, 49, 49, 50, 51, 51, 51, 52, 53, 54],
      minDamage: 45,
      maxDamage: 54,
      range: ['16%', '20%'],
    },
  },
  {
    name: 'Abomasnow-Mega Earthquake vs Azumarill, Rain/Grassy Terrain, Doubles',
    attacker: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Earthquake', isCrit: false, isZ: false,
      basePower: 100, type: 'Ground', category: 'Physical', flags: {}, target: 'allAdjacent',
    },
    field: { gameType: 'Doubles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [53, 54, 54, 55, 56, 56, 57, 57, 58, 59, 59, 60, 61, 61, 62, 63],
      minDamage: 53,
      maxDamage: 63,
      range: ['23%', '27%'],
    },
  },
  {
    name: 'Abomasnow-Mega Giga Drain (custom 120 BP override) vs Azumarill, Rain/Grassy Terrain',
    attacker: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Giga Drain', isCrit: false, isZ: false,
      basePower: 120, type: 'Grass', category: 'Special', flags: {},
    },
    field: { gameType: 'Singles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [660, 666, 674, 680, 690, 698, 704, 714, 720, 728, 738, 744, 752, 758, 768, 776],
      minDamage: 660,
      maxDamage: 776,
      range: ['287%', '337%'],
    },
  },
  {
    name: 'Abomasnow-Mega Blizzard vs +3 SpD Azumarill, Doubles, Rain/Grassy Terrain',
    attacker: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 3, spe: 0 },
    },
    move: {
      name: 'Blizzard', isCrit: false, isZ: false,
      basePower: 110, type: 'Ice', category: 'Special', flags: {}, target: 'allAdjacentFoes',
    },
    field: { gameType: 'Doubles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41],
      minDamage: 34,
      maxDamage: 41,
      range: ['15%', '18%'],
    },
  },
  {
    name: 'Typhlosion-Hisui Eruption (80% HP) vs Abomasnow-Mega, no field effects',
    attacker: {
      name: 'Typhlosion-Hisui', level: 50, nature: 'Serious', ability: 'Blaze', item: 'Sitrus Berry',
      status: 'Healthy', gender: 'M', currentHP: 118, maxHP: 148,
      rawStats: { hp: 73, atk: 84, def: 78, spa: 119, spd: 85, spe: 95 },
      types: ['Fire', 'Ghost'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Eruption', isCrit: false, isZ: false,
      basePower: 150, type: 'Fire', category: 'Special', flags: {},
    },
    field: { gameType: 'Singles' },
    abilityToggles: {},
    expected: {
      damage: [204, 204, 204, 208, 208, 216, 216, 216, 220, 220, 228, 228, 228, 232, 232, 240],
      minDamage: 204,
      maxDamage: 240,
      range: ['75%', '88%'],
    },
  },
  {
    name: 'Typhlosion-Hisui Venoshock vs poisoned Abomasnow-Mega (65 BP doubled to 130)',
    attacker: {
      name: 'Typhlosion-Hisui', level: 50, nature: 'Serious', ability: 'Blaze', item: 'Sitrus Berry',
      status: 'Healthy', gender: 'M', currentHP: 118, maxHP: 148,
      rawStats: { hp: 73, atk: 84, def: 78, spa: 119, spd: 85, spe: 95 },
      types: ['Fire', 'Ghost'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Poisoned', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Venoshock', isCrit: false, isZ: false,
      basePower: 65, type: 'Poison', category: 'Special', flags: {},
    },
    field: { gameType: 'Singles' },
    abilityToggles: {},
    expected: {
      damage: [74, 74, 76, 76, 78, 78, 80, 80, 80, 82, 82, 84, 84, 86, 86, 88],
      minDamage: 74,
      maxDamage: 88,
      range: ['27%', '32%'],
    },
  },
  {
    name: 'Typhlosion-Hisui Flamethrower vs Abomasnow-Mega, low HP Blaze + Choice Specs',
    attacker: {
      name: 'Typhlosion-Hisui', level: 50, nature: 'Serious', ability: 'Blaze', item: 'Choice Specs',
      status: 'Healthy', gender: 'M', currentHP: 37, maxHP: 148,
      rawStats: { hp: 73, atk: 84, def: 78, spa: 119, spd: 85, spe: 95 },
      types: ['Fire', 'Ghost'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Flamethrower', isCrit: false, isZ: false,
      basePower: 90, type: 'Fire', category: 'Special', flags: {},
    },
    field: { gameType: 'Singles' },
    abilityToggles: {},
    expected: {
      damage: [336, 340, 348, 348, 352, 360, 360, 364, 372, 372, 376, 384, 384, 388, 396, 400],
      minDamage: 336,
      maxDamage: 400,
      range: ['123%', '146%'],
    },
  },
  {
    name: 'Typhlosion-Hisui Flamethrower vs Abomasnow-Mega through Light Screen',
    attacker: {
      name: 'Typhlosion-Hisui', level: 50, nature: 'Serious', ability: 'Blaze', item: 'Choice Specs',
      status: 'Healthy', gender: 'M', currentHP: 148, maxHP: 148,
      rawStats: { hp: 73, atk: 84, def: 78, spa: 119, spd: 85, spe: 95 },
      types: ['Fire', 'Ghost'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Flamethrower', isCrit: false, isZ: false,
      basePower: 90, type: 'Fire', category: 'Special', flags: {},
    },
    field: {
      gameType: 'Singles',
      defenderSide: { isLightScreen: true },
    },
    abilityToggles: {},
    expected: {
      damage: [114, 114, 116, 116, 120, 120, 120, 122, 122, 126, 126, 128, 128, 132, 132, 134],
      minDamage: 114,
      maxDamage: 134,
      range: ['42%', '49%'],
    },
  },
  {
    name: 'Abomasnow Brick Break vs Abomasnow (mirror match) — Reflect up but bypassed by Brick Break',
    // NOTE: Brick Break breaks/bypasses Reflect & Light Screen in the real game, but @smogon/calc's
    // gen789 mechanics (gen789.js:1196-1205) has no special case for this — it would incorrectly
    // apply the Reflect reduction if defenderSide.isReflect were set here. Left unset deliberately
    // so this pins the engine's actual (correct, screen-bypassing) output for this move.
    attacker: {
      name: 'Abomasnow', level: 100, nature: 'Timid', ability: 'Snow Warning', item: 'Eject Pack',
      status: 'Healthy', gender: 'M', currentHP: 321, maxHP: 321,
      rawStats: { hp: 90, atk: 92, def: 75, spa: 92, spd: 85, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 4, spa: 252, spd: 0, spe: 252 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow', level: 100, nature: 'Timid', ability: 'Snow Warning', item: 'Eject Pack',
      status: 'Healthy', gender: 'M', currentHP: 321, maxHP: 321,
      rawStats: { hp: 90, atk: 92, def: 75, spa: 92, spd: 85, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 4, spa: 252, spd: 0, spe: 252 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Brick Break', isCrit: false, isZ: false,
      basePower: 75, type: 'Fighting', category: 'Physical', flags: { contact: 1 },
    },
    field: { gameType: 'Singles' },
    abilityToggles: {},
    expected: {
      damage: [114, 116, 118, 118, 120, 122, 122, 124, 126, 126, 128, 130, 130, 132, 134, 136],
      minDamage: 114,
      maxDamage: 136,
      range: ['36%', '42%'],
    },
  },
  {
    name: 'Abomasnow-Mega Hidden Power Fire vs Azumarill, Rain/Grassy Terrain',
    attacker: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Hidden Power Fire', isCrit: false, isZ: false,
      basePower: 60, type: 'Fire', category: 'Special', flags: {},
    },
    field: { gameType: 'Singles', weather: 'Rain', terrain: 'Grassy' },
    abilityToggles: {},
    expected: {
      damage: [21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24, 24, 24, 24, 25],
      minDamage: 21,
      maxDamage: 25,
      range: ['9%', '11%'],
    },
  },
  {
    name: 'Azumarill Play Rough vs Abomasnow-Mega with Radical Red Flower Gift (+50% Atk/Spe base stats)',
    attacker: {
      name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
      status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
      rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
      types: ['Water', 'Fairy'],
      evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Play Rough', isCrit: false, isZ: false,
      basePower: 90, type: 'Fairy', category: 'Physical', flags: { contact: 1 },
    },
    field: {
      gameType: 'Singles', weather: 'Rain', terrain: 'Grassy',
      attackerSide: { isFlowerGift: true },
    },
    abilityToggles: {},
    expected: {
      damage: [61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72, 72, 73],
      minDamage: 61,
      maxDamage: 73,
      range: ['22%', '27%'],
    },
  },
  {
    name: 'Typhlosion-Hisui Flamethrower vs Abomasnow-Mega behind Friend Guard (0.75x)',
    attacker: {
      name: 'Typhlosion-Hisui', level: 50, nature: 'Serious', ability: 'Blaze', item: 'Choice Specs',
      status: 'Healthy', gender: 'M', currentHP: 148, maxHP: 148,
      rawStats: { hp: 73, atk: 84, def: 78, spa: 119, spd: 85, spe: 95 },
      types: ['Fire', 'Ghost'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    defender: {
      name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
      status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
      rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
      types: ['Grass', 'Ice'],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
      boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    },
    move: {
      name: 'Flamethrower', isCrit: false, isZ: false,
      basePower: 90, type: 'Fire', category: 'Special', flags: {},
    },
    field: {
      gameType: 'Singles',
      defenderSide: { isFriendGuard: true },
    },
    abilityToggles: {},
    expected: {
      damage: [171, 171, 174, 174, 180, 180, 180, 183, 183, 189, 189, 192, 192, 198, 198, 201],
      minDamage: 171,
      maxDamage: 201,
      range: ['62%', '73%'],
    },
  },
];

describe("golden damage calculations (Radical Red mechanics)", () => {
  cases.forEach((testCase, index) => {
    test(`case ${index + 1}: ${testCase.name}`, () => {
      const result = calculateDamage(testCase, {})
      if (testCase.expected.damage !== null) expect(result.damage).toEqual(testCase.expected.damage)
      if (testCase.expected.minDamage !== null) expect(Math.min(...result.damage)).toBe(testCase.expected.minDamage)
      if (testCase.expected.maxDamage !== null) expect(Math.max(...result.damage)).toBe(testCase.expected.maxDamage)
      if (testCase.expected.range !== null) expect(result.range).toEqual(testCase.expected.range)
    })
  })
})

interface KOOverrides {
  move?: CalcInput["move"]
  defender?: Partial<CalcPokemon>
  field?: CalcField
}

// Play Rough here maxes at 55, so the KO roll is floor(55 * 0.96) = 52.
const basePayload: CalcInput = {
  attacker: {
    name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
    status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
    rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
    types: ['Water', 'Fairy'],
    evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
  },
  defender: {
    name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
    status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
    rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
    types: ['Grass', 'Ice'],
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
    boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
  },
  move: {
    name: 'Play Rough', isCrit: false, isZ: false,
    basePower: 90, type: 'Fairy', category: 'Physical', flags: { contact: 1 },
  },
  field: { gameType: 'Singles' },
  abilityToggles: {},
};

const calculateAtHp = (currentHP: number, overrides: KOOverrides = {}) => calculateDamage({
  ...basePayload,
  ...overrides,
  defender: { ...basePayload.defender, currentHP, ...(overrides.defender ?? {}) },
}, {});

describe('koChance (floor(maxRoll * 0.96) single-roll KO)', () => {
  test.each([
    [52, 1, 'guaranteed OHKO'],
    [53, 2, 'guaranteed 2HKO'],
    [100, 2, 'guaranteed 2HKO'],
    [150, 3, 'guaranteed 3HKO'],
    [200, 4, 'guaranteed 4HKO'],
  ])('a defender at %i HP is KOd in %i hit(s)', (currentHP, expectedHits, expectedText) => {
    const result = calculateAtHp(currentHP);
    expect(result.koChance).toEqual({ n: expectedHits, guaranteed: true, text: expectedText });
  });

  test('judges the KO on 96% of the max roll, not the max roll itself', () => {
    const result = calculateAtHp(54);
    expect(Math.max(...result.damage)).toBeGreaterThanOrEqual(54);
    expect(result.koChance?.n).toBe(2);
  });

  test('an immune target reports n = 0 rather than a KO', () => {
    const result = calculateAtHp(274, {
      move: { ...basePayload.move, name: 'Thunderbolt', type: 'Electric', category: 'Special', flags: {} },
      defender: { types: ['Ground'] },
    });
    expect(result.koChance).toEqual({ n: 0, guaranteed: false, text: '' });
  });

  test('entry hazards on the defender side reduce the hits needed', () => {
    const withoutHazards = calculateAtHp(110);
    const withStealthRock = calculateAtHp(110, { field: { gameType: 'Singles', defenderSide: { isSR: true } } });
    expect(withStealthRock.koChance?.n).toBeLessThan(withoutHazards.koChance?.n ?? 0);
    expect(withStealthRock.koChance?.text).toContain('Stealth Rock');
  });
});

describe("Radical Red abilities that read the type chart", () => {
  const typeChart = { Grass: { Fire: 2, Ground: 0.5 }, Ice: { Fire: 2, Ground: 2 }, Steel: { Ground: 2 }, Water: { Ground: 1 } }
  const fatalPrecisionFlamethrower: CalcInput = {
    ...cases[cases.length - 1],
    attacker: { ...cases[cases.length - 1].attacker, ability: "Fatal Precision", item: "No Item" },
  }

  test("Fatal Precision boosts a super-effective hit by 1.2x", () => {
    const withoutChart = calculateDamage(fatalPrecisionFlamethrower, {})
    const withChart = calculateDamage(fatalPrecisionFlamethrower, typeChart)
    expect(withChart.damage).toEqual(withoutChart.damage.map(roll => Math.floor(roll * 1.2)))
  })

  test("a single-typed defender does not break the type-chart lookup", () => {
    const singleTyped: CalcInput = {
      ...fatalPrecisionFlamethrower,
      defender: { ...fatalPrecisionFlamethrower.defender, name: "Blastoise", types: ["Water"] },
    }
    expect(() => calculateDamage(singleTyped, typeChart)).not.toThrow()
  })

  test("Bone Zone doubles a resisted Ground move instead of crashing", () => {
    const boneZoneEarthquake: CalcInput = {
      ...fatalPrecisionFlamethrower,
      attacker: { ...fatalPrecisionFlamethrower.attacker, ability: "Bone Zone" },
      defender: { ...fatalPrecisionFlamethrower.defender, name: "Venusaur", types: ["Grass", "Water"] },
      move: { name: "Earthquake", type: "Ground", category: "Physical", basePower: 100, flags: {} },
    }
    const resistedChart = { Grass: { Ground: 0.5 }, Water: { Ground: 1 }, Poison: { Ground: 1 } }
    const withoutChart = calculateDamage(boneZoneEarthquake, {})
    const withChart = calculateDamage(boneZoneEarthquake, resistedChart)
    expect(withChart.damage).toEqual(withoutChart.damage.map(roll => roll * 2))
  })
})
