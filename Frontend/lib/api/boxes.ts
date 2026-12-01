import { pokemonPayload,
  PokemonTypes,
  Natures,
  Items,
  Abilities,
  PokemonStats,
  PokemonMove,
  PokemonMoves,
  PokemonForm,
  PokemonForms,
  Box,
  RawBox,
  createPokemon} from "@/lib/utils/types.ts";

  import {POKEMON_SPRITES} from "@/lib/utils/sprites.ts";
import apiClient from "@/lib/infrastructure/apiClient";

async function fetchMyBoxes() {
  const res = await apiClient.get('/myBoxes');
  return res.data;
}

export async function fetchBoxCount(): Promise<number> {
  const res = await apiClient.get('/myBoxes/count');
  return res.data.count;
}

export async function fetchSingleBox(index: number): Promise<RawBox> {
  const res = await apiClient.get(`/myBoxes/${index}`);
  return res.data.box;
}

export async function fetchAddBox() {
  const res = await apiClient.post('/myBoxes');
  return res.data;
}

export async function fetchRemoveBox(index: string) {
  const res = await apiClient.delete(`/myBoxes/${index}`);
  return res.data;
}

export async function fetchClearBox(index: string) {
  const res = await apiClient.put(`/myBoxes/${index}`);
  return res.data;
}

export async function setAllBoxLevels(level: number): Promise<{ message: string, allBoxes: RawBox[] }> {
  const res = await apiClient.patch('/myBoxes/levels', { level });
  return res.data;
}

async function fetchAddToBox(boxIndex: string, payload: pokemonPayload) {
  const res = await apiClient.post(`/myBoxes/${boxIndex}`, payload);
  return res.data;
}

export function resolveSingleBox(
  rawBox: RawBox,
  abilityList: Abilities,
  itemsList: Items,
  naturesList: Natures,
  movesList: PokemonMoves,
  typeList: PokemonTypes,
): Box {
  const newBox: Box = {};
  for (const [key, pokemon] of Object.entries(rawBox)) {
    if (!pokemon) continue;
    const resolvedItem = typeof pokemon.item === 'string' ? itemsList[pokemon.item] : pokemon.item;
    const resolvedAbility = typeof pokemon.ability === 'string' ? abilityList[pokemon.ability] : pokemon.ability;
    const resolvedAbilities = pokemon.abilities.map(a => typeof a === 'string' ? abilityList[a] : a);
    const resolvedMoves = pokemon.moveset.map(m => typeof m === 'string' ? movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] : m);
    const resolvedAllMoves = pokemon.allMoves.map(m => typeof m === 'string' ? movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] : m);
    const resolvedNature = typeof pokemon.nature === 'string' ? naturesList[pokemon.nature] : pokemon.nature;
    const resolvedType1 = typeof pokemon.type1 === 'string' ? typeList[pokemon.type1] : pokemon.type1;
    const resolvedType2 = typeof pokemon.type2 === 'string' ? typeList[pokemon.type2] : pokemon.type2;
    const resolvedForm = (typeof pokemon.form === 'string' ? pokemon.forms[pokemon.form] : pokemon.form) as unknown as PokemonForm;
    const resolvedStatBoosts: Partial<PokemonStats> = pokemon.statBoosts || { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 };

    for (const rawForm of Object.values(pokemon.forms)) {
      const form = rawForm as unknown as PokemonForm;
      form.ability = typeof rawForm.ability === 'string' ? abilityList[rawForm.ability] : rawForm.ability;
      form.abilities = rawForm.abilities.map(a => typeof a === 'string' ? abilityList[a] : a);
      form.allMoves = rawForm.allMoves.map(m => typeof m === 'string' ? movesList[m.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] : m);
      form.type1 = typeof rawForm.type1 === 'string' ? typeList[rawForm.type1] : rawForm.type1;
      form.type2 = typeof rawForm.type2 === 'string' ? typeList[rawForm.type2] : rawForm.type2;
      form.types = form.type2 && form.type2.name !== "None" ? [form.type1, form.type2] : [form.type1];
      form.sprite = POKEMON_SPRITES(String(form.ID));
    }

    newBox[key] = createPokemon(
      pokemon.name, String(pokemon.ID), POKEMON_SPRITES(String(pokemon.ID)),
      resolvedType1, resolvedType2, pokemon.level, resolvedNature, resolvedItem,
      resolvedAbility, resolvedAbilities, pokemon.baseStats, pokemon.EVs, pokemon.IVs,
      pokemon.finalStats.HP, pokemon.finalStats, resolvedMoves, resolvedAllMoves,
      resolvedForm, pokemon.forms as unknown as PokemonForms, pokemon.gender, pokemon.femaleSprite, resolvedStatBoosts,
      undefined, pokemon.canEvolve ?? false
    );
  }
  return newBox;
}

export async function loadSingleBox(
  index: number,
  abilityList: Abilities,
  itemsList: Items,
  naturesList: Natures,
  movesList: PokemonMoves,
  typeList: PokemonTypes,
): Promise<Box> {
  const rawBox = await fetchSingleBox(index);
  return resolveSingleBox(rawBox, abilityList, itemsList, naturesList, movesList, typeList);
}

export async function addPokemon(boxIndex: string, pokemonData: string) {
  const newPokemonJSON = await fetchAddToBox(boxIndex, { pokemonData });
  return {
    addedPokemon: newPokemonJSON.addedPokemon,
    updatedBox: newPokemonJSON.updatedBox
  }
}

export async function loadMyBoxes(abilityList: Abilities, itemsList: Items, naturesList: Natures, movesList: PokemonMoves, typeList: PokemonTypes) {
        
  const myBoxesJSON = await fetchMyBoxes();
  const loadedBoxes: Box[] = myBoxesJSON.allBoxes
  
  const myBoxes = loadedBoxes.map(box => {
    const newBox: Box = {};
    for (const [key, pokemon] of Object.entries(box)) {
    
      if (!pokemon) continue;
      const resolvedItem = typeof pokemon.item === 'string' ? itemsList[pokemon.item] : pokemon.item;
      const resolvedAbility = typeof pokemon.ability === 'string' ? abilityList[pokemon.ability] : pokemon.ability;
      const resolvedAbilities = pokemon.abilities.map(ability => typeof ability === 'string' ? abilityList[ability] : ability);
      const resolvedMoves = (pokemon.moveset as (string | PokemonMove)[]).map(move => typeof move === 'string' ? movesList[move.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] : move)
      const resolvedAllMoves = (pokemon.allMoves as (string | PokemonMove)[]).map(move => typeof move === 'string' ? movesList[move.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] : move)
      const resolvedNature = typeof pokemon.nature === 'string' ? naturesList[pokemon.nature] : pokemon.nature;
      const resolvedType1 = typeof pokemon.type1 === 'string' ? typeList[pokemon.type1] : pokemon.type1;
      const resolvedType2 = typeof pokemon.type2 === 'string' ? typeList[pokemon.type2] : pokemon.type2;
      const resolvedForm = typeof pokemon.form === 'string' ? pokemon.forms[pokemon.form] : pokemon.form;
      const resolvedStatBoosts: Partial<PokemonStats> = pokemon.statBoosts || {Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0}
      
      for (const form of Object.values(pokemon.forms)) {
        form.ability = typeof form.ability === 'string' ? abilityList[form.ability] : form.ability;    
      
        form.abilities = form.abilities.map(ability => typeof ability === 'string' ? abilityList[ability] : ability);  
        form.allMoves = (form.allMoves as (string | PokemonMove)[]).map(move => 
            typeof move === 'string' ? movesList[move.toLowerCase().replaceAll(/[^a-z0-9]/g, "")] : move
          );  
        form.type1 = typeof form.type1 === 'string' ? typeList[form.type1] : form.type1;  
        form.type2 = typeof form.type2 === 'string' ? typeList[form.type2] : form.type2;  
        form.types = form.type2 && form.type2.name !== "None" ? [form.type1, form.type2] : [form.type1];  
        form.sprite = POKEMON_SPRITES(String(form.ID));
      }
      
      newBox[key] = createPokemon(
                    pokemon.name, 
                    String(pokemon.ID), 
                    POKEMON_SPRITES(pokemon.ID), 
                    resolvedType1, 
                    resolvedType2,
                    pokemon.level, 
                    resolvedNature, 
                    resolvedItem,  
                    resolvedAbility, 
                    resolvedAbilities,
                    pokemon.baseStats, 
                    pokemon.EVs, 
                    pokemon.IVs, 
                    pokemon.finalStats.HP, 
                    pokemon.finalStats, 
                    resolvedMoves, 
                    resolvedAllMoves, 
                    resolvedForm,
                    pokemon.forms, 
                    pokemon.gender,
                    pokemon.femaleSprite,
                    resolvedStatBoosts,
                    undefined,
                    pokemon.canEvolve ?? false
      );
    }
    return newBox;
  });
  return myBoxes;
}

export function resolveBoxes(
    rawBoxes: RawBox[],
    abilityList: Abilities,
    itemsList: Items,
    naturesList: Natures,
    movesList: PokemonMoves,
    typeList: PokemonTypes,
): Box[] {
    return rawBoxes.map(box => resolveSingleBox(box, abilityList, itemsList, naturesList, movesList, typeList));
}