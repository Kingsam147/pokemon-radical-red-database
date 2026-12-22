import { teamPayload,
  PokemonType,
  PokemonTypes,
  Nature,
  Natures,
  Item,
  Items,
  Ability,
  Abilities,
  PokemonStats,
  PokemonMove,
  PokemonMoves,
  PokemonForm,
  PokemonForms,
  Pokemon,
  Team,
  Teams,
  RawTeam,
  RawPokemon,
  TeamSnapshot,
  TrainerInfo, createPokemon} from "@/lib/utils/types.ts";

import { POKEMON_SPRITES } from "@/lib/utils/sprites.ts";
import apiClient from "@/lib/infrastructure/apiClient";

async function fetchAddTeam(playerId: string, payload: teamPayload) {
  const res = await apiClient.post(`/teams/${playerId}`, payload);
  return res.data;
}

async function fetchRemoveTeam(playerId: string, teamName: string) {
  const res = await apiClient.delete(`/teams/${playerId}/${teamName}`);
  return res.data;
}

export async function fetchAllTeams(playerId: string) {
  const res = await apiClient.get(`/teams/${playerId}`);
  return res.data;
}

async function fetchRemoveAllTeams(playerId: string) {
  const res = await apiClient.delete(`/teams/${playerId}`);
  return res.data;
}

export async function addTeam(playerID: string, payload: teamPayload) {
  const teamJSON = await fetchAddTeam(playerID, payload);
  return teamJSON.currentBox;
} 

export async function removeTeam(playerID: string, teamName: string) {
  const teamJSON = await fetchRemoveTeam(playerID, teamName); 
  return teamJSON.currentBox;
}

export async function removeAllTeams(playerID: string) {
  const teamsJSON = await fetchRemoveAllTeams(playerID);
  return teamsJSON.currentBox;
}

export function resolveEnemyTeam(
  team: RawTeam,
  abilityList: Abilities,
  itemsList: Items,
  naturesList: Natures,
  movesList: PokemonMoves,
  typeList: PokemonTypes,
): Team {
  const resolvedTeam: Team = {};
  for (const [slotKey, entry] of Object.entries(team)) {
    if (!entry || slotKey === 'trainerInfo') {
      // At runtime this slot is always null or TrainerInfo — a RawPokemon
      // never sits under the 'trainerInfo' key — but the RawTeam union type
      // can't express that narrowing, so assert it explicitly.
      resolvedTeam[slotKey] = entry as TrainerInfo | null;
      continue;
    }
    const p = entry as RawPokemon;

    const resolvedItem: Item = typeof p.item === 'string' ? itemsList[p.item] : p.item;
    const resolvedAbility: Ability = typeof p.ability === 'string' ? abilityList[p.ability] : p.ability;
    const resolvedAbilities: Ability[] = p.abilities.map(a => typeof a === 'string' ? abilityList[a] : a);
    const resolvedNature: Nature = typeof p.nature === 'string' ? naturesList[p.nature] : p.nature;
    const resolvedType1: PokemonType = typeof p.type1 === 'string' ? typeList[p.type1] : p.type1;
    const resolvedType2: PokemonType = typeof p.type2 === 'string' ? typeList[p.type2] : p.type2;
    const resolvedForm = (typeof p.form === 'string' ? p.forms[p.form] : p.form) as unknown as PokemonForm;
    const resolvedStatBoosts: Partial<PokemonStats> = p.statBoosts || { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 };
    const resolvedMoves: PokemonMove[] = p.moveset.map(m => typeof m === 'string' ? (movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] ?? { name: m }) : m);
    const resolvedAllMoves: PokemonMove[] = p.allMoves.map(m => typeof m === 'string' ? (movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] ?? { name: m }) : m);

    // Resolve each form
    for (const rawForm of Object.values(p.forms)) {
      const form = rawForm as unknown as PokemonForm;
      form.ability = typeof rawForm.ability === 'string' ? abilityList[rawForm.ability] : rawForm.ability;
      form.abilities = rawForm.abilities.map(a =>
        typeof a === 'string' ? abilityList[a] : a
      );

      form.allMoves = rawForm.allMoves.map(m => typeof m === 'string' ? (movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] ?? { name: m }) : m);
      form.type1 = typeof rawForm.type1 === 'string' ? typeList[rawForm.type1] : rawForm.type1;
      form.type2 = typeof rawForm.type2 === 'string' ? typeList[rawForm.type2] : rawForm.type2;
      form.sprite = POKEMON_SPRITES(String(rawForm.ID));
    }

    resolvedTeam[slotKey] = createPokemon(
      p.name,
      String(p.ID),
      POKEMON_SPRITES(String(p.ID)),
      resolvedType1,
      resolvedType2,
      p.level,
      resolvedNature,
      resolvedItem,
      resolvedAbility,
      resolvedAbilities,
      p.baseStats,
      p.EVs,
      p.IVs,
      p.finalStats.HP,
      p.finalStats,
      resolvedMoves,
      resolvedAllMoves,
      resolvedForm,
      p.forms as unknown as PokemonForms,
      p.gender,
      p.femaleSprite,
      resolvedStatBoosts,
      undefined,
      p.canEvolve ?? false
    );
  }
  return resolvedTeam;
}

export async function loadEnemyTeams(abilityList: Abilities, itemsList: Items, naturesList: Natures, movesList: PokemonMoves, typeList: PokemonTypes) {

  const enemyTeamsJSON = await fetchAllTeams('2');
  const resolvedP2Teams: Teams = {};

  for (const [teamName, team] of Object.entries(enemyTeamsJSON.allTeams as Teams)) {
    resolvedP2Teams[teamName] = resolveEnemyTeam(
      team as unknown as RawTeam,
      abilityList,
      itemsList,
      naturesList,
      movesList,
      typeList,
    );
  }

  return resolvedP2Teams;
}

export async function loadMyTeams(
  abilityList: Abilities,
  itemsList: Items,
  naturesList: Natures,
  movesList: PokemonMoves,
  typeList: PokemonTypes
): Promise<Record<string, (Pokemon | null)[]>> {
  const myTeamsJSON = await fetchAllTeams('1');
  const resolved: Record<string, (Pokemon | null)[]> = {};

  for (const [teamName, bench] of Object.entries(myTeamsJSON.allTeams as Record<string, (RawPokemon | null)[]>)) {
    resolved[teamName] = bench.map((p) => {
      if (!p) return null;

      const resolvedItem: Item = typeof p.item === 'string' ? itemsList[p.item] : p.item;
      const resolvedAbility: Ability = typeof p.ability === 'string' ? abilityList[p.ability] : p.ability;
      const resolvedAbilities: Ability[] = p.abilities.map(a => typeof a === 'string' ? abilityList[a] : a);
      const resolvedNature: Nature = typeof p.nature === 'string' ? naturesList[p.nature] : p.nature;
      const resolvedType1: PokemonType = typeof p.type1 === 'string' ? typeList[p.type1] : p.type1;
      const resolvedType2: PokemonType = typeof p.type2 === 'string' ? typeList[p.type2] : p.type2;
      const resolvedForm = (typeof p.form === 'string' ? p.forms[p.form] : p.form) as unknown as PokemonForm;
      const resolvedStatBoosts: Partial<PokemonStats> = p.statBoosts || { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 };
      const resolvedMoves: PokemonMove[] = p.moveset.map(m => typeof m === 'string' ? (movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, '')] ?? { name: m }) : m);
      const resolvedAllMoves: PokemonMove[] = p.allMoves.map(m => typeof m === 'string' ? (movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, '')] ?? { name: m }) : m);

      for (const rawForm of Object.values(p.forms)) {
        const form = rawForm as unknown as PokemonForm;
        form.ability = typeof rawForm.ability === 'string' ? abilityList[rawForm.ability] : rawForm.ability;
        form.abilities = rawForm.abilities.map(a => typeof a === 'string' ? abilityList[a] : a);
        form.allMoves = rawForm.allMoves.map(m => typeof m === 'string' ? (movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, '')] ?? { name: m }) : m);
        form.type1 = typeof rawForm.type1 === 'string' ? typeList[rawForm.type1] : rawForm.type1;
        form.type2 = typeof rawForm.type2 === 'string' ? typeList[rawForm.type2] : rawForm.type2;
        form.types = form.type2 && form.type2.name !== 'None' ? [form.type1, form.type2] : [form.type1];
        form.sprite = POKEMON_SPRITES(String(form.ID));
      }

      return createPokemon(
        p.name, String(p.ID), POKEMON_SPRITES(String(p.ID)),
        resolvedType1, resolvedType2, p.level, resolvedNature, resolvedItem,
        resolvedAbility, resolvedAbilities, p.baseStats, p.EVs, p.IVs,
        p.finalStats.HP, p.finalStats, resolvedMoves, resolvedAllMoves,
        resolvedForm, p.forms as unknown as PokemonForms, p.gender, p.femaleSprite, resolvedStatBoosts,
        undefined, p.canEvolve ?? false
      );
    });
  }

  return resolved;
}

export async function saveFullTeam(playerID: string, teamName: string, bench: (Pokemon | null)[]) {
  const res = await apiClient.put(`/teams/${playerID}/${teamName}`, { bench });
  return res.data;
}

export async function saveTeamSnapshot(teamName: string, snapshot: TeamSnapshot) {
  const res = await apiClient.put(`/teams/1/${encodeURIComponent(teamName)}/snapshot`, snapshot);
  return res.data;
}

// Null for a team saved before turn snapshots existed.
export async function fetchTeamSnapshot(teamName: string): Promise<TeamSnapshot | null> {
  const res = await apiClient.get(`/teams/1/${encodeURIComponent(teamName)}/snapshot`);
  return res.data.snapshot ?? null;
}
