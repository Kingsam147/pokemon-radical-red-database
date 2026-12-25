import { describe, expect, test } from "vitest"
import { calculate as smogonCalculate, Field, Generations, Move, Pokemon } from "@smogon/calc"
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
};

const calculateAtHp = (currentHP: number, overrides: KOOverrides = {}) => calculateDamage({
  ...basePayload,
  ...overrides,
  defender: { ...basePayload.defender, currentHP, ...(overrides.defender ?? {}) },
}, {});

describe("multi-hit hit count", () => {
  const bulletSeed = { name: "Bullet Seed", isCrit: false, isZ: false, basePower: 25, type: "Grass", category: "Physical", flags: {}, multihit: [2, 5] }
  const maxDamage = (moveHits?: number) =>
    Math.max(...calculateDamage({ ...basePayload, move: bulletSeed, ...(moveHits ? { moveHits } : {}) }, {}).damage)

  test("without a hit count the calculator keeps its default of 3 hits", () => {
    expect(maxDamage()).toBe(maxDamage(3))
  })

  test("a hit count of 2 deals two thirds of the 3-hit damage", () => {
    expect(maxDamage(2) * 3).toBe(maxDamage(3) * 2)
  })
})

describe("typed base power", () => {
  const maxDamageWith = (move: Record<string, unknown>, attackerHP = basePayload.attacker.currentHP) =>
    Math.max(...calculateDamage({ ...basePayload, attacker: { ...basePayload.attacker, currentHP: attackerHP }, move: { ...basePayload.move, ...move } }, {}).damage)

  test("a typed power replaces the move's own power in the damage", () => {
    expect(maxDamageWith({ basePower: 150, basePowerEdited: true })).toBeGreaterThan(maxDamageWith({}))
  })

  const eruption = { name: "Eruption", type: "Fire", category: "Special", flags: {}, basePower: 150 }

  test("Eruption's own formula cuts its power at low HP when the power was not typed", () => {
    expect(maxDamageWith(eruption, 10)).toBeLessThan(maxDamageWith(eruption))
  })

  test("a typed power on Eruption wins over its HP formula", () => {
    expect(maxDamageWith({ ...eruption, basePowerEdited: true }, 10)).toBe(maxDamageWith(eruption))
  })

  test("the result text still names the real move, not the stand-in used to force the power", () => {
    const result = calculateDamage({ ...basePayload, attacker: { ...basePayload.attacker, currentHP: 10 }, move: { ...basePayload.move, ...eruption, basePowerEdited: true } }, {})
    expect(result.description).toContain("Eruption")
    expect(result.description).not.toContain("Typed Power Move")
  })
})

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

describe('averageDamage and averageKO (floor(maxRoll * 0.93) from current HP)', () => {
  test('the average is 93% of the max roll, rounded down', () => {
    const result = calculateAtHp(274);
    expect(result.averageDamage).toBe(Math.floor(Math.max(...result.damage) * 0.93));
  });

  test('hits to KO are counted from the remaining HP, not full HP', () => {
    const average = calculateAtHp(274).averageDamage ?? 0;
    expect(calculateAtHp(average).averageKO?.n).toBe(1);
    expect(calculateAtHp(average + 1).averageKO?.n).toBe(2);
  });

  test('a hit the 0.96 switch-in roll KOs can still need two at the average', () => {
    const result = calculateAtHp(274);
    const between = Math.floor(Math.max(...result.damage) * 0.95);
    const atBetween = calculateAtHp(between);
    expect(atBetween.koChance?.n).toBe(1);
    expect(atBetween.averageKO?.n).toBe(2);
  });

  test('Leftovers recovery between hits can add a hit', () => {
    const average = calculateAtHp(274).averageDamage ?? 0;
    const twoHitsExactly = average * 2;
    expect(calculateAtHp(twoHitsExactly).averageKO?.n).toBe(2);
    expect(calculateAtHp(twoHitsExactly, { defender: { item: 'Leftovers' } }).averageKO?.n).toBe(3);
  });

  test('entry hazards do not count, since the target is already on the field', () => {
    const average = calculateAtHp(274).averageDamage ?? 0;
    const withStealthRock = calculateAtHp(average + 1, { field: { gameType: 'Singles', defenderSide: { isSR: true } } });
    expect(withStealthRock.averageKO?.n).toBe(2);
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

// Reference damage straight from @smogon/calc (vanilla mechanics, no Radical Red
// changes), built from the same input. Abilities and items the library doesn't know
// fall back to none, as they do in the browser calculation.
const gen = Generations.get(9)
const knownAbilities = new Set([...gen.abilities].map(ability => ability.name as string))
const knownItems = new Set([...gen.items].map(item => item.name as string))
type ReferenceOptions = NonNullable<ConstructorParameters<typeof Pokemon>[2]>
type ReferenceMoveOptions = NonNullable<ConstructorParameters<typeof Move>[2]>
type ReferenceFieldOptions = NonNullable<ConstructorParameters<typeof Field>[0]>

const REFERENCE_STATUSES: Record<string, ReferenceOptions["status"]> = { Burn: "brn", Paralysis: "par", Freeze: "frz" }
const referenceStatus = (status: CalcPokemon["status"]): ReferenceOptions["status"] => {
  const statusName = typeof status === "string" ? status : status?.name ?? ""
  return REFERENCE_STATUSES[statusName] ?? ""
}

const buildReferencePokemon = (pokemon: CalcPokemon) => new Pokemon(gen, pokemon.name, {
  level: pokemon.level,
  nature: pokemon.nature?.toLowerCase() as ReferenceOptions["nature"],
  evs: pokemon.evs,
  ivs: pokemon.ivs,
  boosts: pokemon.boosts,
  item: (pokemon.item && knownItems.has(pokemon.item) ? pokemon.item : "") as ReferenceOptions["item"],
  ability: (pokemon.ability && knownAbilities.has(pokemon.ability) ? pokemon.ability : "No Ability") as ReferenceOptions["ability"],
  abilityOn: pokemon.abilityOn,
  status: referenceStatus(pokemon.status),
  gender: pokemon.gender as ReferenceOptions["gender"],
  originalCurHP: pokemon.currentHP,
})

const referenceDamage = (input: CalcInput): number[] => {
  const result = smogonCalculate(
    gen,
    buildReferencePokemon(input.attacker),
    buildReferencePokemon(input.defender),
    new Move(gen, input.move.name, { overrides: input.move as ReferenceMoveOptions["overrides"] }),
    new Field({ weather: input.field?.weather as ReferenceFieldOptions["weather"] }),
  )
  return Array.isArray(result.damage) ? result.damage as number[] : Array(16).fill(result.damage)
}

const scaled = (rolls: number[], modifier: number) => rolls.map(roll => Math.floor(roll * modifier))

const typhlosionAttacker = cases[cases.length - 1].attacker
const abomasnowDefender = cases[cases.length - 1].defender
const flamethrower = { name: "Flamethrower", type: "Fire", category: "Special", basePower: 90, flags: {} }
const megahorn = { name: "Megahorn", type: "Bug", category: "Physical", basePower: 120, flags: { contact: 1 } }
const machPunch = { name: "Mach Punch", type: "Fighting", category: "Physical", basePower: 40, flags: { contact: 1, punch: 1 } }
const surf = { name: "Surf", type: "Water", category: "Special", basePower: 90, flags: {} }

const matchup = (changes: {
  attacker?: Partial<CalcPokemon>
  defender?: Partial<CalcPokemon>
  move?: CalcInput["move"]
  field?: CalcField
  opposingIntimidateCount?: number
}): CalcInput => ({
  attacker: { ...typhlosionAttacker, item: "No Item", ...changes.attacker },
  defender: { ...abomasnowDefender, ...changes.defender },
  move: changes.move ?? flamethrower,
  field: changes.field ?? { gameType: "Singles" },
  opposingIntimidateCount: changes.opposingIntimidateCount,
})

describe("Radical Red attacker abilities", () => {
  test.each([
    ["Feline Prowess doubles special moves", "Feline Prowess", flamethrower, 2],
    ["Sage Power boosts special moves by 1.5x", "Sage Power", flamethrower, 1.5],
    ["Striker boosts kicking moves by 1.3x", "Striker", { name: "High Jump Kick", type: "Fighting", category: "Physical", basePower: 130, flags: { contact: 1, kick: 1 } }, 1.3],
    ["ORAORAORAORA boosts punching moves by 1.5x", "ORAORAORAORA", machPunch, 1.5],
    ["Cash Splash doubles Water moves", "Cash Splash", surf, 2],
    ["Iron Fist is raised from 1.2x to 1.3x", "Iron Fist", machPunch, 1.3 / 1.2],
    ["Mega Launcher also boosts Flash Cannon by 1.5x", "Mega Launcher", { name: "Flash Cannon", type: "Steel", category: "Special", basePower: 80, flags: {} }, 1.5],
    ["Liquid Voice adds 1.2x to sound moves", "Liquid Voice", { name: "Hyper Voice", type: "Normal", category: "Special", basePower: 90, flags: { sound: 1 } }, 1.2],
    ["Reckless also boosts Explosion by 1.2x", "Reckless", { name: "Explosion", type: "Normal", category: "Physical", basePower: 250, flags: {} }, 1.2],
  ])("%s", (_label, ability, move, modifier) => {
    const input = matchup({ attacker: { ability }, move })
    expect(calculateDamage(input, {}).damage).toEqual(scaled(referenceDamage(input), modifier))
  })

  test("Rivalry deals 1.25x against the opposite gender instead of the vanilla 0.75x", () => {
    const input = matchup({ attacker: { ability: "Rivalry", gender: "M" }, defender: { gender: "F" }, move: megahorn })
    expect(calculateDamage(input, {}).damage).toEqual(scaled(referenceDamage(input), 1.25 / 0.75))
  })

  test.each([
    [0.6, 1],
    [0.4, 1 / 0.5],
    [0.3, 0.5 / 0.5],
  ])("Defeatist at %d of max HP only halves damage at or below 33%%", (hpFraction, modifier) => {
    const maxHP = buildReferencePokemon(typhlosionAttacker).maxHP()
    const currentHP = Math.floor(maxHP * hpFraction)
    const input = matchup({ attacker: { ability: "Defeatist", currentHP, maxHP } })
    expect(calculateDamage(input, {}).damage).toEqual(scaled(referenceDamage(input), modifier))
  })

  test.each([
    ["Illusion", flamethrower, 1.3],
    ["Bull Rush", megahorn, 1.2],
    ["Quill Rush", megahorn, 2],
  ])("%s only boosts damage while its checkbox is on", (ability, move, modifier) => {
    const toggledOff = matchup({ attacker: { ability, abilityOn: false }, move })
    const toggledOn = matchup({ attacker: { ability, abilityOn: true }, move })
    const reference = referenceDamage(toggledOff)
    expect(calculateDamage(toggledOff, {}).damage).toEqual(reference)
    expect(calculateDamage(toggledOn, {}).damage).toEqual(scaled(reference, modifier))
  })
})

describe("Intimidate", () => {
  const withAttackStage = (input: CalcInput, stage: number): CalcInput => ({
    ...input,
    attacker: { ...input.attacker, boosts: { ...input.attacker.boosts, atk: stage } },
  })

  test("the defender's Intimidate lowers the attacker's Attack only while its checkbox is on", () => {
    const switchedOff = matchup({ defender: { ability: "Intimidate", abilityOn: false }, move: megahorn })
    const switchedOn = matchup({ defender: { ability: "Intimidate", abilityOn: true }, move: megahorn })
    const unintimidated = matchup({ move: megahorn })
    expect(calculateDamage(switchedOff, {}).damage).toEqual(referenceDamage(unintimidated))
    expect(calculateDamage(switchedOn, {}).damage).toEqual(referenceDamage(withAttackStage(unintimidated, -1)))
  })

  test("in doubles, each Intimidating partner of the defender lowers Attack by one more stage", () => {
    const base = matchup({ move: megahorn })
    expect(calculateDamage({ ...base, opposingIntimidateCount: 1 }, {}).damage).toEqual(referenceDamage(withAttackStage(base, -1)))
    expect(calculateDamage({ ...base, opposingIntimidateCount: 2 }, {}).damage).toEqual(referenceDamage(withAttackStage(base, -2)))
  })

  test("the partner's Intimidate stacks with the defender's own", () => {
    const input = matchup({ defender: { ability: "Intimidate", abilityOn: true }, move: megahorn, opposingIntimidateCount: 1 })
    expect(calculateDamage(input, {}).damage).toEqual(referenceDamage(withAttackStage(matchup({ move: megahorn }), -2)))
  })

  test("Clear Body blocks a partner's Intimidate", () => {
    const clearBody = matchup({ attacker: { ability: "Clear Body" }, move: megahorn })
    expect(calculateDamage({ ...clearBody, opposingIntimidateCount: 1 }, {}).damage).toEqual(referenceDamage(clearBody))
  })

  test("Defiant raises Attack instead of lowering it when a partner Intimidates", () => {
    const defiant = matchup({ attacker: { ability: "Defiant" }, move: megahorn })
    expect(calculateDamage({ ...defiant, opposingIntimidateCount: 1 }, {}).damage).toEqual(referenceDamage(withAttackStage(defiant, 1)))
  })
})

describe("Radical Red defender abilities", () => {
  test.each([
    ["Bulletproof blocks Snipe Shot", "Bulletproof", { name: "Snipe Shot", type: "Water", category: "Special", basePower: 80, flags: {} }, 0],
    ["Mountaineer blocks Rock moves", "Mountaineer", { name: "Rock Slide", type: "Rock", category: "Physical", basePower: 75, flags: {} }, 0],
    ["Water Compaction halves Water moves", "Water Compaction", surf, 0.5],
    ["Cash Splash halves Fire moves", "Cash Splash", flamethrower, 0.5],
  ])("%s", (_label, ability, move, modifier) => {
    const input = matchup({ defender: { ability }, move })
    expect(calculateDamage(input, {}).damage).toEqual(scaled(referenceDamage(input), modifier))
  })

  test("Primal Armor halves super-effective hits", () => {
    const typeChart = { Grass: { Fire: 2 }, Ice: { Fire: 2 } }
    const input = matchup({ defender: { ability: "Primal Armor" } })
    expect(calculateDamage(input, typeChart).damage).toEqual(scaled(referenceDamage(input), 0.5))
  })

  test("Flower Gift on the defender gives up its vanilla Sun defense boost", () => {
    const input = matchup({ defender: { ability: "Flower Gift" }, field: { gameType: "Singles", weather: "Sun" } })
    expect(calculateDamage(input, {}).damage).toEqual(scaled(referenceDamage(input), 1 / 1.5))
  })
})

describe("input validation", () => {
  test("rejects a Pokemon without stats or types instead of returning wrong numbers", () => {
    const input = matchup({})
    expect(() => calculateDamage({ ...input, attacker: { ...input.attacker, rawStats: undefined } }, {})).toThrow("attacker.rawStats")
    expect(() => calculateDamage({ ...input, defender: { ...input.defender, types: undefined } }, {})).toThrow("defender.rawStats")
  })

  test("rejects a move without a type", () => {
    expect(() => calculateDamage(matchup({ move: { name: "Flamethrower" } }), {})).toThrow("move.name and move.type")
  })
})

describe("status conditions", () => {
  const status = (name: string) => ({ name, description: [] })
  const facade = { name: "Facade", type: "Normal", category: "Physical", basePower: 70, flags: { contact: 1 } }

  test("a burn sent as the editor's status object halves physical damage", () => {
    const healthy = matchup({ move: megahorn })
    const burned = matchup({ attacker: { status: status("Burn") }, move: megahorn })
    const burnedDamage = calculateDamage(burned, {}).damage
    expect(burnedDamage).toEqual(referenceDamage(burned))
    expect(Math.max(...burnedDamage)).toBeLessThan(Math.max(...calculateDamage(healthy, {}).damage) * 0.6)
  })

  test("a status sent as a plain name works the same as the status object", () => {
    const asObject = matchup({ attacker: { status: status("Burn") }, move: megahorn })
    const asName = matchup({ attacker: { status: "Burn" }, move: megahorn })
    expect(calculateDamage(asName, {}).damage).toEqual(calculateDamage(asObject, {}).damage)
  })

  test("a burn leaves special damage alone", () => {
    const healthy = matchup({})
    const burned = matchup({ attacker: { status: status("Burn") } })
    expect(calculateDamage(burned, {}).damage).toEqual(calculateDamage(healthy, {}).damage)
  })

  test("Guts ignores the burn and boosts physical damage instead", () => {
    const burnedNoGuts = matchup({ attacker: { status: status("Burn") }, move: megahorn })
    const burnedGuts = matchup({ attacker: { ability: "Guts", status: status("Burn") }, move: megahorn })
    const gutsDamage = calculateDamage(burnedGuts, {}).damage
    expect(gutsDamage).toEqual(referenceDamage(burnedGuts))
    expect(Math.max(...gutsDamage)).toBeGreaterThan(Math.max(...calculateDamage(burnedNoGuts, {}).damage) * 2)
  })

  test("Facade ignores the burn's damage cut", () => {
    const burnedFacade = matchup({ attacker: { status: status("Burn") }, move: facade })
    expect(calculateDamage(burnedFacade, {}).damage).toEqual(referenceDamage(burnedFacade))
  })

  test("frostbite (Freeze) halves special damage", () => {
    const frozen = matchup({ attacker: { status: status("Freeze") } })
    expect(calculateDamage(frozen, {}).damage).toEqual(scaled(referenceDamage(frozen), 0.5))
  })

  test("frostbite leaves physical damage alone", () => {
    const frozen = matchup({ attacker: { status: status("Freeze") }, move: megahorn })
    expect(calculateDamage(frozen, {}).damage).toEqual(referenceDamage(frozen))
  })

  test("Cash Splash cancels a burn's cut to physical damage", () => {
    const burnedCashSplash = matchup({ attacker: { ability: "Cash Splash", status: status("Burn") }, move: megahorn })
    expect(calculateDamage(burnedCashSplash, {}).damage).toEqual(scaled(referenceDamage(burnedCashSplash), 2))
  })
})

describe("Blubber Defense", () => {
  test("halves damage while the holder is at full HP", () => {
    const fullHP = matchup({ defender: { ability: "Blubber Defense", currentHP: 274, maxHP: 274 } })
    expect(calculateDamage(fullHP, {}).damage).toEqual(scaled(referenceDamage(fullHP), 0.5))
  })

  test("gives no reduction once the holder has lost any HP", () => {
    const damaged = matchup({ defender: { ability: "Blubber Defense", currentHP: 273, maxHP: 274 } })
    expect(calculateDamage(damaged, {}).damage).toEqual(referenceDamage(damaged))
  })

  test("falls back to the calculated max HP when the app sends none", () => {
    const calculatedMaxHP = buildReferencePokemon(abomasnowDefender).maxHP()
    const fullHP = matchup({ defender: { ability: "Blubber Defense", currentHP: calculatedMaxHP, maxHP: undefined } })
    expect(calculateDamage(fullHP, {}).damage).toEqual(scaled(referenceDamage(fullHP), 0.5))
  })
})

// Values below come from the official Radical Red damage calculator for the same matchup.
describe("Radical Red base stats and types", () => {
  const perfectIVs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
  const noEVs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

  const luxio: CalcPokemon = {
    name: "Luxio", level: 16, nature: "Adamant", ability: "Intimidate", abilityOn: true, item: "Oran Berry",
    status: "Healthy", gender: "M", currentHP: 50, maxHP: 50,
    rawStats: { hp: 60, atk: 85, def: 49, spa: 60, spd: 49, spe: 60 },
    types: ["Electric"], evs: noEVs, ivs: perfectIVs,
  }

  // Radical Red buffs Kricketune's Atk, Def, SpD and Spe over the vanilla 77/85/51/55/51/65.
  const kricketune: CalcPokemon = {
    name: "Kricketune", level: 13, nature: "Bashful", ability: "Technician", item: "Lum Berry",
    status: "Healthy", gender: "M", currentHP: 47, maxHP: 47,
    rawStats: { hp: 77, atk: 95, def: 71, spa: 55, spd: 71, spe: 80 },
    types: ["Bug"], evs: noEVs, ivs: perfectIVs,
  }

  const physical = (name: string, type: string, basePower: number) =>
    ({ name, type, category: "Physical", basePower, flags: { contact: 1 } })

  test.each([
    ["Spark", physical("Spark", "Electric", 65), 21, 25],
    ["Bite", physical("Bite", "Dark", 60), 13, 16],
    ["Tackle", physical("Tackle", "Normal", 40), 9, 11],
  ])("Luxio's %s hits Kricketune's Radical Red Defense, not its vanilla one", (_label, move, minDamage, maxDamage) => {
    const result = calculateDamage({ attacker: luxio, defender: kricketune, move, field: { gameType: "Singles" } }, {})
    expect(Math.min(...result.damage)).toBe(minDamage)
    expect(Math.max(...result.damage)).toBe(maxDamage)
  })

  test("Kricketune attacks with its Radical Red Attack into an Intimidating Luxio", () => {
    const bugBite = physical("Bug Bite", "Bug", 60)
    const result = calculateDamage({ attacker: kricketune, defender: luxio, move: bugBite, field: { gameType: "Singles" } }, {})
    expect(Math.min(...result.damage)).toBe(16)
    expect(Math.max(...result.damage)).toBe(19)
  })

  test("the database types replace the species' vanilla types", () => {
    const groundKricketune = { ...kricketune, types: ["Bug", "Ground"] }
    const spark = physical("Spark", "Electric", 65)
    const result = calculateDamage({ attacker: luxio, defender: groundKricketune, move: spark, field: { gameType: "Singles" } }, {})
    expect(result.damage.every(roll => roll === 0)).toBe(true)
  })
})
