"use client"

import React, { useEffect, useRef, useState, Fragment } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { runCalc, runAllCalcs, resolveDefenderSlot, markerResultKey } from "@/lib/api/runCalcs"
import { TYPED_INPUT_DEBOUNCE_MS, typedCalcInputSignature, instantCalcInputSignature } from "@/lib/calc/calcInputSignature"
import EffectivenessTooltip from "@/components/PokemonEditor/typePopup";
import WatchOutReminder from "@/components/PokemonEditor/watchOutReminder";
import ReminderPill from "@/components/PokemonEditor/reminderPill";
import SwitchPredictionReminders from "@/components/PokemonEditor/switchPredictionReminders";
import { ListOrdered, Shield, Swords } from "lucide-react";
import {
    RoleContext, RoleScoreLine, assignDoublesRole, assignSinglesRole, doublesDamageScoreLines,
    doublesSupportScoreLines, moveTags, singlesRoleScoreLines,
} from "@/lib/battle/aiRoles";
import { DOUBLES_DAMAGE_FOOTNOTES, DOUBLES_SUPPORT_FOOTNOTES, SINGLES_FOOTNOTES } from "@/lib/battle/roleScoreTables";
import {
    PokemonStats,
    PokemonMove,
    Natures,
    Items,
    PokemonStatuses,
    PokemonMoves,
    Gender,
    Pokemon,
    DamageResult,
} from "@/lib/utils/types";
import { Hazards, fieldToggleRecalcSignature } from "@/lib/hooks/useBattleField";
import { ITEM_SPRITE, TYPE_SPRITES, FEMALE_POKEMON_SPRITES, TYPE_ICONS } from "@/lib/utils/sprites";
import { fetchTypeInteractions } from "@/lib/api/misc"
import { useAuth0 } from "@auth0/auth0-react";
import { activateSession, patchSession, saveSession } from "@/lib/api/session";
import { buildMoveSelectorOptions } from "./moveSelectorOptions";
import { EffectiveStats, StatModifier, getEffectiveStats, getStatModifiers, readFieldConditions } from "@/lib/battle/effectiveStats";
import { defaultMoveHits, moveHitRange } from "@/lib/battle/switchInScore";
import { DoublesMoveMarker, SinglesMarker, doublesMoveMarkers, singlesMoveMarkers } from "@/lib/battle/moveMarkers";
import { MoveChanges, moveKey as moveOptionKey } from "@/lib/hooks/useBench";
import { activeItemName } from "@/lib/utils/formatters";
import "./pokemonEditor.css"

// Background session saves are batched more loosely; they never block the UI.
const SESSION_PATCH_DEBOUNCE_MS = 500;

// Text color and tooltip name for a Final stat halved by a status condition.
const STATUS_STAT_DISPLAY: Record<string, { className: string, label: string }> = {
    Burn: { className: "pokemon-editor-final-stat-burn", label: "Burn" },
    Paralysis: { className: "pokemon-editor-final-stat-paralysis", label: "Paralysis" },
    Freeze: { className: "pokemon-editor-final-stat-frostbite", label: "Frostbite" },
};

type Props = {
    pokemon: Pokemon | null
    player: 1 | 2
    slotIndex: number
    battleMode: string
    doublesType: string
    teamName?: string
    toggleHazard: (player: 1 | 2, key: string) => void
    p1Hazards: Hazards
    p2Hazards: Hazards
    activeEffects: string[]
    natureOptions: Natures
    itemOptions: Items
    statusOptions: PokemonStatuses
    allMoveOptions: PokemonMoves
    restrictedMode: boolean
    player1Bench: (Pokemon | null)[]
    player2Bench: (Pokemon | null)[]
    faintPokemon: (player: 1 | 2, slotIndex: number) => void
    switchInScore?: number | null

    updatePokemonForm: (player: 1 | 2, slotIndex: number, newFormName: string) => void
    updatePokemonHp: (player: 1 | 2, slotIndex: number, hp: number) => void
    updatePokemonStatus: (player: 1 | 2, slotIndex: number, status: string) => void
    updatePokemonNature: (player: 1 | 2, slotIndex: number, natuerName: string) => void
    updatePokemonItem: (player: 1 | 2, slotIndex: number, itemName: string) => void
    updatePokemonAbility: (player: 1 | 2, slotIndex: number, abilityName: string) => void
    updateAbilityToggle: (player: 1 | 2, slotIndex: number, toggledOn: boolean) => void
    updateItemConsumed: (player: 1 | 2, slotIndex: number, consumed: boolean) => void
    updatePokemonMove: (player: 1 | 2, slotIndex: number, moveIndex: number, changes: MoveChanges) => void
    updatePokemonGender: (player: 1 | 2, slotIndex: number, gender: Gender) => void
    updatePokemonStat: (player: 1 | 2, slotIndex: number, statCategory: "baseStats" | "IVs" | "EVs" | "statBoosts", statName: keyof PokemonStats, value: string) => void
    updatePokemonLevel: (player: 1 | 2, slotIndex: number, level: string) => void
}

const DOUBLES_ACTIVE_SLOTS = [0, 1]

const BOOSTED_STAT_CLASS = "pokemon-editor-final-stat-boosted"

type HpAdjustDirection = "decrease" | "increase"

const SINGLES_MARKER_TITLES: Record<SinglesMarker, string> = {
    green: "KOs in 1 hit (average roll)",
    yellow: "Strongest move: 2 hits to KO (average roll)",
    orange: "Strongest move: 3 hits to KO (average roll)",
    red: "Strongest move: 4 or more hits to KO (average roll)",
}

const doublesMarkTitle = (mark: "green" | "yellow" | null, targetName: string): string => {
    if (mark === "green") return `KOs ${targetName}`
    if (mark === "yellow") return `Strongest move on ${targetName}`
    return `No mark on ${targetName}`
}

interface RoleCard {
    label: string
    Icon: typeof Swords
    tone: "red" | "blue"
    lines: RoleScoreLine[]
    footnotes: string[]
}

// The AI role of an enemy Pokemon and the score cards for the current battle mode.
// Singles Role Scores and Doubles Support Moves only appear when something situational
// applies; Damage Move Scoring always shows in doubles.
const enemyRoleCards = (pokemon: Pokemon, isDoubles: boolean, context: RoleContext): { role: string, cards: RoleCard[] } => {
    if (isDoubles) {
        const role = assignDoublesRole(pokemon, context)
        const cards: RoleCard[] = [
            { label: "Damage Move Scoring", Icon: Swords, tone: "red", lines: doublesDamageScoreLines(role), footnotes: DOUBLES_DAMAGE_FOOTNOTES },
        ]
        const supportLines = doublesSupportScoreLines(pokemon, role, context)
        if (supportLines) cards.push({ label: "Doubles Support Moves", Icon: Shield, tone: "blue", lines: supportLines, footnotes: role === "Setup attacker" ? DOUBLES_SUPPORT_FOOTNOTES : [] })
        return { role, cards }
    }
    const role = assignSinglesRole(pokemon, context)
    const singlesLines = singlesRoleScoreLines(pokemon, role, context)
    const cards: RoleCard[] = singlesLines
        ? [{ label: "Singles Role Scores", Icon: ListOrdered, tone: "blue", lines: singlesLines, footnotes: SINGLES_FOOTNOTES }]
        : []
    return { role, cards }
}

// The marker slot is always rendered, so every move button keeps the same width.
function MoveMarkers({ singles, doubles, isDoubles, targetNames }: {
    singles: SinglesMarker | null
    doubles: DoublesMoveMarker | null
    isDoubles: boolean
    targetNames: [string, string]
}) {
    if (!isDoubles) {
        return (
            <span className="pokemon-editor-move-marker-slot">
                {singles && <span className={`pokemon-editor-move-marker pokemon-editor-move-marker-${singles}`} title={SINGLES_MARKER_TITLES[singles]} aria-label={SINGLES_MARKER_TITLES[singles]} />}
            </span>
        )
    }
    if (!doubles) return <span className="pokemon-editor-move-marker-slot pokemon-editor-move-marker-slot-doubles" />
    const titles = doubles.marks.map((mark, index) => doublesMarkTitle(mark, targetNames[index]))
    if (doubles.spread) {
        const label = `Spread move: ${titles.join(", ")}`
        return (
            <span className="pokemon-editor-move-marker-slot pokemon-editor-move-marker-slot-doubles">
                <span className="pokemon-editor-move-marker pokemon-editor-move-marker-split" title={label} aria-label={label}>
                    <span className={`pokemon-editor-move-marker-half pokemon-editor-move-marker-${doubles.marks[0] ?? "empty"}`} />
                    <span className={`pokemon-editor-move-marker-half pokemon-editor-move-marker-${doubles.marks[1] ?? "empty"}`} />
                </span>
            </span>
        )
    }
    return (
        <span className="pokemon-editor-move-marker-slot pokemon-editor-move-marker-slot-doubles">
            {doubles.marks.map((mark, index) => (
                <span key={index} className={`pokemon-editor-move-marker pokemon-editor-move-marker-${mark ?? "empty"}`} title={titles[index]} aria-label={titles[index]} />
            ))}
        </span>
    )
}

type BattleStatName = "Atk" | "Def" | "SpA" | "SpD" | "Spe"

// A Final stat with every active item / ability / status multiplier applied. A status
// drop keeps its status color; otherwise any boost turns the number purple.
const finalStatDisplay = (
    effectiveStats: EffectiveStats,
    modifiers: StatModifier[],
    stat: BattleStatName,
): { value: number, className?: string, title?: string } => {
    const active = modifiers.filter(modifier => (modifier.multipliers[stat] ?? 1) !== 1)
    const statusModifier = active.find(modifier => modifier.kind === "status")
    const statusDisplay = statusModifier ? STATUS_STAT_DISPLAY[statusModifier.source] : undefined
    const boosts = active.filter(modifier => modifier.kind === "boost")
    const descriptions = [
        ...(statusDisplay ? [`Halved by ${statusDisplay.label}`] : []),
        ...boosts.map(modifier => `Boosted by ${modifier.source} (×${modifier.multipliers[stat]})`),
    ]
    const boostClass = boosts.length > 0 ? BOOSTED_STAT_CLASS : undefined
    return {
        value: effectiveStats[stat],
        className: statusDisplay ? statusDisplay.className : boostClass,
        title: descriptions.length > 0 ? descriptions.join(" · ") : undefined,
    }
}

const VALID_BASE_POWER = /^\d{1,3}$/

// The parent keys this by move name and base power, so a committed value or a move
// swap remounts it with a fresh draft. Commits on Enter or blur; anything that is not a
// whole number from 0 to 999 snaps back to the last valid power.
function MoveBasePowerInput({ basePower, edited, originalBasePower, moveNumber, onCommit }: {
    basePower: number
    edited: boolean
    originalBasePower: number | undefined
    moveNumber: number
    onCommit: (basePower: number) => void
}) {
    const [draft, setDraft] = useState(String(basePower));

    const commit = () => {
        const trimmed = draft.trim();
        if (!VALID_BASE_POWER.test(trimmed)) {
            setDraft(String(basePower));
            return;
        }
        const typed = Number(trimmed);
        setDraft(String(typed));
        if (typed !== basePower) onCommit(typed);
    };

    return (
        <input
            type="text"
            inputMode="numeric"
            aria-label={`Move ${moveNumber} Base Power`}
            title={edited ? `Changed from ${originalBasePower ?? "the move's own power"}` : `Move ${moveNumber} Base Power`}
            className={`pokemon-editor-move-base-power-input${edited ? " pokemon-editor-move-override" : ""}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
            }}
        />
    );
}


export default function PokemonEditor({
    pokemon, player, slotIndex,
    battleMode, doublesType,
    teamName,
    toggleHazard, p1Hazards, p2Hazards, activeEffects,
    natureOptions, itemOptions, statusOptions, allMoveOptions, restrictedMode,
    updatePokemonForm, updatePokemonHp, updatePokemonStatus,
    updatePokemonNature, updatePokemonItem, updatePokemonAbility, updateAbilityToggle, updateItemConsumed,
    updatePokemonMove, updatePokemonGender, updatePokemonStat, updatePokemonLevel,
    player1Bench, player2Bench, faintPokemon, switchInScore
}: Props) {

    const { isAuthenticated } = useAuth0();

    const isDoubles = battleMode === "doubles"
    const hazards = player === 1 ? p1Hazards : p2Hazards;

    // Single dependency for the batch-recalc effect: changes only when a field toggle
    // that actually affects this side's displayed damage flips.
    const fieldRecalcSignature = fieldToggleRecalcSignature(player, p1Hazards, p2Hazards);

    const [moveCrits, setMoveCrits] = useState<Record<string, boolean[]>>({});
    const [moveZPowered, setMoveZPowered] = useState<Record<string, boolean[]>>({});
    const [selectedMove, setSelectedMove] = useState<{ player: number, slot: number, moveIdx: number } | null>(null)
    const [damageResults, setDamageResults] = useState<Record<string, DamageResult | null>>({});
    const [calcLoadingKeys, setCalcLoadingKeys] = useState<Set<string>>(new Set());

    // The target choice is tied to the Pokemon that made it, so a new Pokemon entering
    // this slot starts back on opposing slot 1 without needing a reset effect.
    const [targetSelection, setTargetSelection] = useState<{ pokemonName: string | undefined, slot: number }>({ pokemonName: undefined, slot: 0 });
    const targetSlot = targetSelection.pokemonName === pokemon?.name ? targetSelection.slot : 0;
    const calcBattleMode = battleMode as "singles" | "doubles";
    const defenderBench = player === 1 ? player2Bench : player1Bench;
    const defenderSlot = resolveDefenderSlot(defenderBench, calcBattleMode, targetSlot);
    const defender = defenderBench[defenderSlot] ?? null;
    const ownKey = `p${player}-${slotIndex}`;
    const heldItem = pokemon ? activeItemName(pokemon) : "None";

    const [sessionId, setSessionId] = useState<string | null>(null);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const patchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [percentDraft, setPercentDraft] = useState<{ pokemonName: string, text: string } | null>(null);
    const percentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const activePercentDraft = percentDraft && percentDraft.pokemonName === pokemon?.name ? percentDraft.text : null;

    useEffect(() => {
        return () => {
            if (percentTimerRef.current) clearTimeout(percentTimerRef.current);
        };
    }, [pokemon?.name]);

    const commitPercentDraft = (text: string) => {
        if (percentTimerRef.current) clearTimeout(percentTimerRef.current);
        setPercentDraft(null);
        if (!pokemon) return;
        const percent = Math.max(0, Math.min(Number(text) || 0, 100));
        updatePokemonHp(player, slotIndex, Math.round((percent / 100) * pokemon.maxHp));
    };

    // Adds or removes a percent of max HP. Reaching 0 HP faints the Pokemon; healing a
    // fainted one brings it back as Healthy. Any other status is left alone.
    const [hpAdjust, setHpAdjust] = useState<{ direction: HpAdjustDirection, amount: string }>({ direction: "decrease", amount: "" });
    const applyHpAdjust = () => {
        if (!pokemon) return;
        const percent = Math.max(0, Math.min(Number(hpAdjust.amount) || 0, 100));
        if (percent === 0) return;
        const change = Math.round((percent / 100) * pokemon.maxHp);
        const signedChange = hpAdjust.direction === "increase" ? change : -change;
        const newHp = Math.max(0, Math.min(pokemon.currentHp + signedChange, pokemon.maxHp));
        updatePokemonHp(player, slotIndex, newHp);
        const isFainted = pokemon.status.name === "Fainted";
        if (newHp === 0 && !isFainted) updatePokemonStatus(player, slotIndex, "Fainted");
        if (newHp > 0 && isFainted) updatePokemonStatus(player, slotIndex, "Healthy");
    };
    const [typeInteractions, setTypeInteractions] = useState({
        "immunities": [],
        "doubleResistances": [],
        "resistances": [],
        "weaknesses": [],
        "doubleWeaknesses": [],
    });

    const toggleMoveCrit = (key: string, moveIdx: number) => {
        setMoveCrits(prev => {
            const current = prev[key] ?? [false, false, false, false];
            const updated = [...current];
            updated[moveIdx] = !updated[moveIdx];
            return { ...prev, [key]: updated };
        });
    };

    const toggleMoveZ = (key: string, moveIdx: number) => {
        setMoveZPowered(prev => {
            const current = prev[key] ?? [false, false, false, false];
            const updated = [...current];
            updated[moveIdx] = !updated[moveIdx];
            return { ...prev, [key]: updated };
        });
    };

    useEffect(() => {
        if (!isAuthenticated || !teamName || !pokemon || player !== 1) return;

        const newSessionId = crypto.randomUUID();
        // newSessionId is a fresh random UUID generated for the session-activation call below,
        // not a value derivable during render; it must be produced and stored here.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSessionId(newSessionId);
        setSaveStatus('idle');

        activateSession(newSessionId, 1, teamName, pokemon.name).catch(() => {
            setSessionId(null);
        });

        return () => {
            if (patchTimerRef.current) clearTimeout(patchTimerRef.current);
        };
    }, [pokemon?.name, teamName, isAuthenticated, player]);

    const immediatePatch = (changes: Record<string, unknown>) => {
        if (!sessionId) return;
        patchSession(sessionId, changes).catch(() => {});
    };

    const debouncedPatch = (changes: Record<string, unknown>) => {
        if (!sessionId) return;
        if (patchTimerRef.current) clearTimeout(patchTimerRef.current);
        patchTimerRef.current = setTimeout(() => {
            patchSession(sessionId, changes).catch(() => {});
        }, SESSION_PATCH_DEBOUNCE_MS);
    };

    const handleSave = async () => {
        if (!sessionId || !teamName || !pokemon) return;
        setSaveStatus('saving');
        try {
            await saveSession(sessionId, teamName, pokemon.name, restrictedMode);
            setSaveStatus('saved');
            setTimeout(() => setSaveStatus('idle'), 2000);
        } catch {
            setSaveStatus('error');
            setTimeout(() => setSaveStatus('idle'), 3000);
        }
    };

    useEffect(() => {
        if (!pokemon) return;
        fetchTypeInteractions(pokemon.type1.name, pokemon.type2.name)
            .then((res) => setTypeInteractions(res.TypeInteractions))
            .catch(() => console.error("Error fetching type interactions"));
    }, [pokemon?.types]);

    // Each editor shows only its own slot's damage, so it only calculates its own moves
    // against its resolved target, and re-runs when either side of that matchup changes.
    // Clicked or selected changes recalculate at once; when only typed numbers changed,
    // the calculation waits for a short pause in typing. In doubles the defender's
    // partner is included too, because its Intimidate lowers this Pokemon's Attack.
    const opposingPartner = calcBattleMode === "doubles" ? defenderBench[defenderSlot === 0 ? 1 : 0] ?? null : null;
    const instantCalcSignature = [
        instantCalcInputSignature(pokemon),
        instantCalcInputSignature(defender),
        instantCalcInputSignature(opposingPartner),
        defenderSlot,
        JSON.stringify(activeEffects),
        fieldRecalcSignature,
        battleMode,
    ].join("|");
    const typedCalcSignature = `${typedCalcInputSignature(pokemon)}|${typedCalcInputSignature(defender)}`;
    const lastInstantCalcSignatureRef = useRef<string | undefined>(undefined);

    useEffect(() => {
        if (!pokemon) return;
        const runCalcsNow = () => {
            runAllCalcs(player, slotIndex, pokemon, targetSlot, player1Bench, player2Bench, p1Hazards, p2Hazards, activeEffects, calcBattleMode, moveCrits, moveZPowered, setDamageResults, setCalcLoadingKeys)
        };
        if (lastInstantCalcSignatureRef.current !== instantCalcSignature) {
            lastInstantCalcSignatureRef.current = instantCalcSignature;
            runCalcsNow();
            return;
        }
        const timer = setTimeout(runCalcsNow, TYPED_INPUT_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [instantCalcSignature, typedCalcSignature]);

    // Doubles KO markers: every move against both opposing actives, whichever one the
    // damage display is aimed at. Shared calc cache entries make the second pass cheap.
    const markerCalcSignature = calcBattleMode === "doubles" ? [
        instantCalcSignature,
        typedCalcInputSignature(defenderBench[0] ?? null),
        typedCalcInputSignature(defenderBench[1] ?? null),
        typedCalcInputSignature(pokemon),
        JSON.stringify(moveCrits[ownKey] ?? []),
        JSON.stringify(moveZPowered[ownKey] ?? []),
    ].join("|") : "";

    useEffect(() => {
        if (!pokemon || !markerCalcSignature) return;
        const timer = setTimeout(() => {
            DOUBLES_ACTIVE_SLOTS.forEach(opposingSlot => {
                if (!defenderBench[opposingSlot]) return;
                runAllCalcs(player, slotIndex, pokemon, targetSlot, player1Bench, player2Bench, p1Hazards, p2Hazards, activeEffects, calcBattleMode, moveCrits, moveZPowered, setDamageResults, undefined, opposingSlot)
            });
        }, TYPED_INPUT_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [markerCalcSignature]);

    const prevMoveStateRef = useRef<{
        name?: string;
        moveset?: PokemonMove[];
        crits?: boolean[];
        zPowered?: boolean[];
    }>({});

    useEffect(() => {
        if (!pokemon) return;
        const previous = prevMoveStateRef.current;
        const currentCrits = moveCrits[ownKey] ?? [];
        const currentZPowered = moveZPowered[ownKey] ?? [];

        if (previous.name === pokemon.name && previous.moveset) {
            pokemon.moveset.forEach((move, idx) => {
                const movesetChanged = JSON.stringify(move) !== JSON.stringify(previous.moveset?.[idx]);
                const critChanged = (previous.crits?.[idx] ?? false) !== (currentCrits[idx] ?? false);
                const zChanged = (previous.zPowered?.[idx] ?? false) !== (currentZPowered[idx] ?? false);
                if (movesetChanged || critChanged || zChanged) {
                    runCalc(
                        player, slotIndex, idx, pokemon, targetSlot, player1Bench, player2Bench,
                        p1Hazards, p2Hazards, activeEffects, calcBattleMode,
                        moveCrits, moveZPowered, setDamageResults, setCalcLoadingKeys
                    );
                }
            });
        }

        prevMoveStateRef.current = {
            name: pokemon.name,
            moveset: pokemon.moveset,
            crits: currentCrits,
            zPowered: currentZPowered,
        };
    }, [
        JSON.stringify(pokemon?.moveset),
        JSON.stringify(moveCrits[ownKey]),
        JSON.stringify(moveZPowered[ownKey]),
    ]);

    if (!pokemon) return null;

    const moveSelectorOptions = buildMoveSelectorOptions(restrictedMode, player, pokemon.allMoves, allMoveOptions);

    const activeSlotCount = isDoubles ? DOUBLES_ACTIVE_SLOTS.length : 1;
    const pokemonOnField = [...player1Bench.slice(0, activeSlotCount), ...player2Bench.slice(0, activeSlotCount)];
    const fieldConditions = readFieldConditions(activeEffects, pokemonOnField);
    const effectiveStats = getEffectiveStats(pokemon, fieldConditions, { applyStages: true });
    const statModifiers = getStatModifiers(pokemon, fieldConditions, { applyStages: true });

    const getSaveButtonClass = () => {
        if (saveStatus === 'saved') return "pokemon-editor-save-button pokemon-editor-save-button-saved";
        if (saveStatus === 'error') return "pokemon-editor-save-button pokemon-editor-save-button-error";
        return "pokemon-editor-save-button pokemon-editor-save-button-idle";
    };

    const getHealthBarClass = () => {
        const ratio = pokemon.currentHp / pokemon.maxHp;
        if (ratio > 0.5) return "pokemon-editor-health-bar-fill pokemon-editor-health-bar-high";
        if (ratio > 0.2) return "pokemon-editor-health-bar-fill pokemon-editor-health-bar-medium";
        return "pokemon-editor-health-bar-fill pokemon-editor-health-bar-low";
    };

    const enemyRole = player !== 2 ? null : enemyRoleCards(pokemon, isDoubles, {
        ownBench: player2Bench,
        ownSlot: slotIndex,
        opposingActives: isDoubles ? [player1Bench[0] ?? null, player1Bench[1] ?? null] : [player1Bench[0] ?? null],
        opposingHazards: p1Hazards,
        ownHazards: p2Hazards,
        allMoveOptions,
    });

    const ownResults = pokemon.moveset.map((move, moveIdx) => damageResults[`p${player}-${slotIndex}-move${moveIdx}`]);
    const singlesMarkers = isDoubles ? [] : singlesMoveMarkers(pokemon.moveset, ownResults);
    const doublesMarkers = isDoubles
        ? doublesMoveMarkers(pokemon.moveset, DOUBLES_ACTIVE_SLOTS.map(opposingSlot => defenderBench[opposingSlot]
            ? pokemon.moveset.map((move, moveIdx) => damageResults[markerResultKey(player, slotIndex, moveIdx, opposingSlot)])
            : []) as [typeof ownResults, typeof ownResults])
        : [];
    const markerTargetNames = DOUBLES_ACTIVE_SLOTS.map(opposingSlot => defenderBench[opposingSlot]?.name ?? `active ${opposingSlot + 1}`) as [string, string];

    return (
        <Card
            key={`${player}-${slotIndex}`}
            className={`pokemon-editor-card ${isDoubles ? "pokemon-editor-card-doubles" : "pokemon-editor-card-singles"}`}
        >
            {enemyRole ?
                <div className="pokemon-editor-card-header">
                    <div className="pokemon-editor-score-line">
                        <span className="pokemon-editor-role" title={`AI role: ${enemyRole.role}`}>{enemyRole.role}</span>
                        <p className="pokemon-editor-switch-score">{`Switch-in Score: ${switchInScore ?? "–"}`}</p>
                    </div>
                    <div className="pokemon-editor-reminder-row">
                        <WatchOutReminder />
                        {enemyRole.cards.map((card) => (
                            <ReminderPill
                                key={card.label}
                                label={card.label}
                                Icon={card.Icon}
                                tone={card.tone}
                                items={card.lines.map((line) => ({ label: line.label, score: line.score }))}
                                footnotes={card.footnotes}
                            />
                        ))}
                    </div>
                </div>
                : (
                    <div className="pokemon-editor-card-header">
                        <div className="pokemon-editor-reminder-row">
                            <SwitchPredictionReminders />
                        </div>
                    </div>
                )
            }
            <div className={isDoubles ? "pokemon-editor-scroll-wrapper-doubles" : ""}>
                <CardContent className="p-4">

                    <div className="pokemon-editor-hazard-grid">
                        <button
                            type="button"
                            onClick={() => toggleHazard(player as 1 | 2, "spikes")}
                            title="Toggle Spikes (0-3 layers)"
                            className={`pokemon-editor-hazard-button ${hazards.spikes > 0 ? "pokemon-editor-hazard-button-active" : "pokemon-editor-hazard-button-inactive"}`}
                        >
                            SPIKES: {hazards.spikes}
                        </button>

                        <button
                            type="button"
                            onClick={() => toggleHazard(player as 1 | 2, "tSpikes")}
                            title="Toggle Toxic Spikes (0-2 layers)"
                            className={`pokemon-editor-hazard-button ${hazards.tSpikes > 0 ? "pokemon-editor-hazard-button-active" : "pokemon-editor-hazard-button-inactive"}`}
                        >
                            T-SPIKES: {hazards.tSpikes}
                        </button>

                        {[
                            { id: "sRock", label: "STEALTH ROCKS" },
                            { id: "stickyWebs", label: "STICKY WEBS" },
                        ].map((h) => (
                            <button
                                type="button"
                                key={h.id}
                                onClick={() => toggleHazard(player as 1 | 2, h.id)}
                                title={`Toggle ${h.label}`}
                                className={`pokemon-editor-hazard-button ${hazards[h.id as keyof typeof hazards] ? "pokemon-editor-hazard-button-active" : "pokemon-editor-hazard-button-inactive"}`}
                            >
                                {h.label}
                            </button>
                        ))}
                    </div>

                    <div className={isDoubles ? "pokemon-editor-header-sticky" : "pokemon-editor-header-standard"}>
                        <div className={isDoubles ? "pokemon-editor-header-row-doubles" : "pokemon-editor-header-row-singles"}>
                            <div className="pokemon-editor-header-left">
                                <img
                                    src={(pokemon.gender === "F" && pokemon.femaleSprite) ?
                                        FEMALE_POKEMON_SPRITES(pokemon.ID) : pokemon.sprite}
                                    alt={pokemon.name}
                                    className="pokemon-editor-sprite"
                                />
                                <div className="pokemon-editor-header-text">
                                    <h3 className="pokemon-editor-pokemon-name" title={pokemon.name}>{pokemon.name}</h3>
                                    <div className="pokemon-editor-level-row">
                                        <label htmlFor={`pokemon-level-${player}-${slotIndex}`} className="pokemon-editor-level-label">Lv.</label>
                                        <Input
                                            id={`pokemon-level-${player}-${slotIndex}`}
                                            type="number"
                                            title="Pokemon Level (1-100)"
                                            placeholder="1"
                                            value={pokemon.level}
                                            onChange={(e) => {
                                                updatePokemonLevel(player, slotIndex, e.target.value);
                                                debouncedPatch({ level: Number(e.target.value) || 1 });
                                            }}
                                            className="pokemon-editor-level-input"
                                        />
                                    </div>
                                    <div className="pokemon-editor-type-sprites-column">
                                        <TooltipProvider>
                                            {pokemon.types.map((type) => (
                                                <Tooltip key={type.name} delayDuration={100}>
                                                    <TooltipTrigger asChild>
                                                        <img
                                                            className={isDoubles ? "pokemon-editor-type-sprite-doubles" : "pokemon-editor-type-sprite-singles"}
                                                            src={TYPE_SPRITES(type.name)}
                                                            alt={type.name}
                                                        />
                                                    </TooltipTrigger>
                                                    <TooltipContent side="bottom" className="pokemon-editor-tooltip-content">
                                                        <EffectivenessTooltip typeInteractions={typeInteractions} />
                                                    </TooltipContent>
                                                </Tooltip>
                                            ))}
                                        </TooltipProvider>
                                    </div>
                                </div>
                            </div>
                            <>
                                <div className="pokemon-editor-form-gender-grid">
                                    <Label className="pokemon-editor-select-label">Form:</Label>
                                    <Select
                                        value={pokemon.form.formName}
                                        onValueChange={(val) => updatePokemonForm(player, slotIndex, val)}
                                    >
                                        <SelectTrigger className="pokemon-editor-form-trigger" title="Select Pokemon Form">
                                            <SelectValue placeholder="Select Form" className="truncate" />
                                        </SelectTrigger>
                                        <SelectContent position="popper" side="bottom">
                                            {Object.keys(pokemon.forms).map((form) => (
                                                <SelectItem key={form} value={form}>{form}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>

                                    <Label className="pokemon-editor-select-label">Gender:</Label>
                                    <Select
                                        value={pokemon.gender}
                                        onValueChange={(val) => updatePokemonGender(player, slotIndex, val as Gender)}
                                    >
                                        <SelectTrigger className="pokemon-editor-gender-trigger" title="Select Pokemon Gender">
                                            <SelectValue placeholder="Select Gender" />
                                        </SelectTrigger>
                                        <SelectContent position="popper" side="bottom">
                                            {["M", "F", "Both", "N"].map((gender) => (
                                                <SelectItem key={gender} value={gender}>{gender}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </>

                            <div className="pokemon-editor-pills-column">
                                <span className="pokemon-editor-nature-pill" title={pokemon.nature.name}>
                                    <span className="pokemon-editor-pill-text">{pokemon.nature.name}</span>
                                </span>
                                <span className="pokemon-editor-item-pill" title={heldItem}>
                                    <span className="pokemon-editor-pill-text">{heldItem}</span>
                                    <img className="pokemon-editor-item-pill-sprite" src={ITEM_SPRITE(heldItem)} alt={`${heldItem} icon`} />
                                </span>
                                <span className="pokemon-editor-ability-pill" title={pokemon.ability.name}>
                                    <span className="pokemon-editor-pill-text">{pokemon.ability.name}</span>
                                </span>
                                {isDoubles && (
                                    <div className="pokemon-editor-target-row">
                                        <Label className="pokemon-editor-target-label">Target:</Label>
                                        <Select
                                            value={defenderSlot >= 0 ? String(defenderSlot) : ""}
                                            onValueChange={(value) => setTargetSelection({ pokemonName: pokemon.name, slot: Number(value) })}
                                        >
                                            <SelectTrigger className="pokemon-editor-target-trigger" title="Choose which opposing active Pokemon these damage numbers are for">
                                                <SelectValue placeholder="No opposing Pokemon" />
                                            </SelectTrigger>
                                            <SelectContent position="popper" side="bottom">
                                                {DOUBLES_ACTIVE_SLOTS.map((slot) => {
                                                    const opponent = defenderBench[slot];
                                                    return (
                                                        <SelectItem key={slot} value={String(slot)} disabled={!opponent} className="pokemon-editor-target-option">
                                                            {`Slot ${slot + 1}: ${opponent ? opponent.name : "(empty)"}`}
                                                        </SelectItem>
                                                    );
                                                })}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                                {player === 1 && isAuthenticated && teamName && sessionId && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={saveStatus === 'saving'}
                                        onClick={handleSave}
                                        className={getSaveButtonClass()}
                                    >
                                        {saveStatus === 'saving' ? 'Saving…' :
                                            saveStatus === 'saved' ? 'Saved!' :
                                                saveStatus === 'error' ? 'Error' :
                                                    'Save'}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="pokemon-editor-hp-row">
                        <span className={isDoubles ? "pokemon-editor-hp-label-doubles" : "pokemon-editor-hp-label-singles"}>HP:</span>
                        <div className="pokemon-editor-hp-inputs-wrapper">
                            <div className="pokemon-editor-hp-inputs-row">
                                <div className="pokemon-editor-hp-current-section">
                                    <label htmlFor={`hp-current-${player}-${slotIndex}`} className="sr-only">Current HP</label>
                                    <Input
                                        id={`hp-current-${player}-${slotIndex}`}
                                        type="number"
                                        title="Current HP"
                                        placeholder="HP"
                                        value={pokemon.currentHp}
                                        onChange={(e) => {
                                            const val = Math.max(0, Math.min(Number(e.target.value) || 0, pokemon.maxHp));
                                            updatePokemonHp(player, slotIndex, val);
                                        }}
                                        className={isDoubles ? "pokemon-editor-hp-current-input-doubles" : "pokemon-editor-hp-current-input-singles"}
                                    />
                                    <span className="pokemon-editor-hp-max-label">/ {pokemon.maxHp}</span>
                                </div>

                                <div className="pokemon-editor-hp-percent-column">
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    title={pokemon.status.name === "Fainted" ? "Restore this Pokemon from fainted" : "Faint this Pokemon"}
                                    className="pokemon-editor-faint-button"
                                    onClick={() => faintPokemon(player, slotIndex)}
                                >
                                    {pokemon.status.name === "Fainted" ? "Unfaint" : "Faint"}
                                </Button>
                                <div className="pokemon-editor-hp-percent-section">
                                    <label htmlFor={`hp-percent-${player}-${slotIndex}`} className="sr-only">HP Percentage</label>
                                    <Input
                                        id={`hp-percent-${player}-${slotIndex}`}
                                        type="number"
                                        title="HP Percentage (0-100)"
                                        placeholder="%"
                                        value={activePercentDraft ?? Math.round((pokemon.currentHp / pokemon.maxHp) * 100)}
                                        onChange={(e) => {
                                            const text = e.target.value;
                                            setPercentDraft({ pokemonName: pokemon.name, text });
                                            if (percentTimerRef.current) clearTimeout(percentTimerRef.current);
                                            percentTimerRef.current = setTimeout(() => commitPercentDraft(text), TYPED_INPUT_DEBOUNCE_MS);
                                        }}
                                        onBlur={() => {
                                            if (activePercentDraft !== null) commitPercentDraft(activePercentDraft);
                                        }}
                                        className="pokemon-editor-hp-percent-input"
                                    />
                                    <span className="pokemon-editor-hp-percent-label">%</span>
                                    <div className="pokemon-editor-hp-adjust">
                                        <select
                                            aria-label="HP adjust direction"
                                            title="Increase or decrease HP"
                                            value={hpAdjust.direction}
                                            onChange={(event) => setHpAdjust({ ...hpAdjust, direction: event.target.value as HpAdjustDirection })}
                                            className="pokemon-editor-hp-adjust-direction"
                                        >
                                            <option value="decrease">−</option>
                                            <option value="increase">+</option>
                                        </select>
                                        <Input
                                            type="number"
                                            aria-label="HP adjust percent"
                                            title="Percent of max HP to add or remove"
                                            placeholder="%"
                                            min={0}
                                            max={100}
                                            step="any"
                                            value={hpAdjust.amount}
                                            onChange={(event) => setHpAdjust({ ...hpAdjust, amount: event.target.value })}
                                            onKeyDown={(event) => {
                                                if (event.key === "Enter") applyHpAdjust();
                                            }}
                                            className="pokemon-editor-hp-adjust-input"
                                        />
                                        <span className="pokemon-editor-hp-percent-label">%</span>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            title="Apply the HP change"
                                            className="pokemon-editor-hp-adjust-apply"
                                            onClick={applyHpAdjust}
                                        >
                                            Apply
                                        </Button>
                                    </div>
                                </div>
                                </div>
                            </div>

                            <div className="pokemon-editor-health-bar-wrapper">
                                <div
                                    className={getHealthBarClass()}
                                    style={{ "--health-width": `${(pokemon.currentHp / pokemon.maxHp) * 100}%` } as React.CSSProperties}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pokemon-editor-damage-rolls-label">
                        {(() => {
                            const activeMoveIdx = selectedMove?.player === player && selectedMove?.slot === slotIndex ? selectedMove.moveIdx : null;
                            if (activeMoveIdx === null) return "Damage Rolls: click a move";
                            const activeKey = `p${player}-${slotIndex}-move${activeMoveIdx}`;
                            if (calcLoadingKeys.has(activeKey)) {
                                return <span className="pokemon-editor-calc-shimmer" />;
                            }
                            const result = damageResults[activeKey];
                            if (!result) return "Damage Rolls: —";
                            const rolls = `Damage Rolls: (${result.damage.join(", ")})`;
                            if (result.averageDamage === undefined || !defender?.maxHp) return rolls;
                            return `${rolls}  Avg: ${result.averageDamage} (${Math.round((result.averageDamage / defender.maxHp) * 100)}%)`;
                        })()}
                    </div>

                    {pokemon.baseStats && pokemon.statBoosts && (
                        <div className="pokemon-editor-stats-section">
                            <div className="pokemon-editor-stats-moves-row">
                                <div className="pokemon-editor-stats-container">
                                    <Label className="pokemon-editor-stats-label">Stats</Label>
                                    <div className="pokemon-editor-stats-grid">
                                        <div></div>
                                        <div className="pokemon-editor-stats-header-cell">Base</div>
                                        <div className="pokemon-editor-stats-header-cell">IV</div>
                                        <div className="pokemon-editor-stats-header-cell">EV</div>
                                        <div className="pokemon-editor-stats-header-cell">Boost</div>
                                        <div className="pokemon-editor-stats-header-cell">Final</div>

                                        {(["HP", "Atk", "Def", "SpA", "SpD", "Spe"] as const).map((stat) => {
                                            const statLabels = { HP: "HP", Atk: "Atk", Def: "Def", SpA: "SpA", SpD: "SpD", Spe: "Spe" }
                                            const finalDisplay = stat === "HP"
                                                ? { value: pokemon.finalStats.HP, className: undefined, title: undefined }
                                                : finalStatDisplay(effectiveStats, statModifiers, stat);
                                            const isIncrease = stat !== "HP" && pokemon.nature.increase === stat && pokemon.nature.increase !== pokemon.nature.decrease;
                                            const isDecrease = stat !== "HP" && pokemon.nature.decrease === stat && pokemon.nature.increase !== pokemon.nature.decrease;
                                            const statLabelClass = isIncrease
                                                ? "pokemon-editor-stat-label-increase"
                                                : isDecrease
                                                    ? "pokemon-editor-stat-label-decrease"
                                                    : "pokemon-editor-stat-label-neutral";
                                            return (
                                                <Fragment key={stat}>
                                                    <div className={statLabelClass}>{statLabels[stat]}</div>
                                                    <Input type="number" aria-label={`${stat} Base Stat`} title={`${stat} Base Stat`} placeholder="Base" value={pokemon.baseStats![stat]} onChange={(e) => updatePokemonStat(player, slotIndex, "baseStats", stat, e.target.value)} className="pokemon-editor-base-stat-input" />
                                                    <Input type="number" aria-label={`${stat} IV (0-31)`} title={`${stat} IV (0-31)`} placeholder="IV" value={Math.max(0, Math.min(pokemon.IVs[stat] || 0, 31))} onChange={(e) => {
                                                        updatePokemonStat(player, slotIndex, "IVs", stat, e.target.value);
                                                        debouncedPatch({ IVs: { ...pokemon.IVs, [stat]: Number(e.target.value) || 0 } });
                                                    }} className="pokemon-editor-iv-input" />
                                                    <Input type="number" aria-label={`${stat} EV (0-252)`} title={`${stat} EV (0-252)`} placeholder="EV" value={Math.max(0, Math.min(pokemon.EVs[stat] || 0, 252))} onChange={(e) => {
                                                        updatePokemonStat(player, slotIndex, "EVs", stat, e.target.value);
                                                        debouncedPatch({ EVs: { ...pokemon.EVs, [stat]: Number(e.target.value) || 0 } });
                                                    }} className="pokemon-editor-ev-input" />
                                                    {stat === "HP" ? (
                                                        <div className="h-7" />
                                                    ) : (
                                                        <select aria-label={`${stat} Stat Boost Stage`} title={`${stat} Stat Boost Stage`} value={pokemon.statBoosts![stat] || ""} onChange={(e) => updatePokemonStat(player, slotIndex, "statBoosts", stat, e.target.value || "0")} className="pokemon-editor-boost-select">
                                                            {[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map((stage) => (
                                                                <option key={stage} value={stage === 0 ? "" : stage.toString()}>
                                                                    {stage === 0 ? "--" : (stage > 0 ? `+${stage}` : stage)}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    )}
                                                    <div
                                                        className={finalDisplay.className ? `pokemon-editor-final-stat-cell ${finalDisplay.className}` : "pokemon-editor-final-stat-cell"}
                                                        title={finalDisplay.title}
                                                    >
                                                        {finalDisplay.value}
                                                    </div>
                                                </Fragment>
                                            )
                                        })}
                                    </div>
                                </div>

                                <div className="pokemon-editor-moves-container">
                                    <Label className="pokemon-editor-moves-label">Moves</Label>
                                    {pokemon.moveset.map((move, moveIdx) => {
                                        const accuracy = move.accuracy;
                                        const hasSecondary = move.secondary !== null && move.secondary !== undefined;
                                        const isStatus = move.category === "Status";
                                        const resultKey = `p${player}-${slotIndex}-move${moveIdx}`;
                                        const result = damageResults[resultKey];
                                        const isCalcLoading = calcLoadingKeys.has(resultKey);
                                        const isSelected = selectedMove?.player === player && selectedMove?.slot === slotIndex && selectedMove?.moveIdx === moveIdx;

                                        const accuracyClass = isStatus ? "" : accuracy != null && accuracy < 90
                                            ? "pokemon-editor-move-button-low-accuracy"
                                            : accuracy != null && accuracy < 100
                                                ? "pokemon-editor-move-button-mid-accuracy"
                                                : "";
                                        const tags = moveTags(move, allMoveOptions);
                                        const moveNameClass = tags.includes("entryHazard")
                                            ? "pokemon-editor-move-name-hazard"
                                            : tags.includes("statBoost")
                                            ? "pokemon-editor-move-name-stat-boost"
                                            : isStatus
                                            ? "pokemon-editor-move-name-status"
                                            : hasSecondary
                                                ? "pokemon-editor-move-name-secondary"
                                                : "pokemon-editor-move-name-default";

                                        return (
                                            <div key={moveIdx} className="pokemon-editor-move-row">
                                            <button
                                                type="button"
                                                title={`Calculate damage for ${move.name || `Move ${moveIdx + 1}`}`}
                                                onClick={async () => {
                                                    const isSame = isSelected;
                                                    setSelectedMove(isSame ? null : { player, slot: slotIndex, moveIdx });
                                                    await runCalc(player, slotIndex, moveIdx, pokemon, targetSlot, player1Bench, player2Bench, p1Hazards, p2Hazards, activeEffects, calcBattleMode, moveCrits, moveZPowered, setDamageResults, setCalcLoadingKeys);
                                                }}
                                                className={`pokemon-editor-move-button ${isSelected ? "pokemon-editor-move-button-selected" : `pokemon-editor-move-button-unselected ${accuracyClass}`}`}
                                            >
                                                <span className={`pokemon-editor-move-name-span ${moveNameClass}`}>{move.name || `Move ${moveIdx + 1}`}</span>
                                                <span className={`pokemon-editor-move-result-span ${isStatus ? "pokemon-editor-move-result-status" : ""}`}>
                                                    {isCalcLoading && !isStatus
                                                        ? <span className="pokemon-editor-calc-shimmer" />
                                                        : result && move.category !== "Status"
                                                            ? `${result.range[0]} – ${result.range[1]}`
                                                            : "—"
                                                    }
                                                </span>
                                            </button>
                                            <MoveMarkers
                                                singles={singlesMarkers[moveIdx] ?? null}
                                                doubles={doublesMarkers[moveIdx] ?? null}
                                                isDoubles={isDoubles}
                                                targetNames={markerTargetNames}
                                            />
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="pokemon-editor-dropdowns-row">
                                <div className="pokemon-editor-dropdowns-left">
                                    <div className="pokemon-editor-dropdown-grid">
                                        <Label className="pokemon-editor-nature-label">Nature:</Label>
                                        <Select value={pokemon.nature.name} onValueChange={(val) => { updatePokemonNature(player, slotIndex, val); immediatePatch({ nature: val }); }}>
                                            <SelectTrigger className="pokemon-editor-nature-trigger" title="Select Pokemon Nature">
                                                <SelectValue placeholder="Select Nature" />
                                            </SelectTrigger>
                                            <SelectContent position="popper" side="bottom">
                                                {Object.keys(natureOptions ?? {}).map((nature) => (
                                                    <SelectItem key={nature} value={nature} className="pokemon-editor-nature-option">{nature}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="pokemon-editor-dropdown-grid">
                                        <Label className="pokemon-editor-item-label">Item:</Label>
                                        <div className="pokemon-editor-item-row">
                                            <Select value={pokemon.item?.name ?? "None"} onValueChange={(val) => { updatePokemonItem(player, slotIndex, val); immediatePatch({ item: val }); }}>
                                                <SelectTrigger className="pokemon-editor-item-trigger" title="Select Held Item">
                                                    <SelectValue placeholder="Select Item" />
                                                </SelectTrigger>
                                                <SelectContent position="popper" side="bottom">
                                                    {Object.keys(itemOptions ?? {}).map((item) => (
                                                        <SelectItem key={item} value={item} className="pokemon-editor-item-option">{item}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            {(pokemon.item?.name ?? "None") !== "None" && (
                                                <label className="pokemon-editor-item-consumed-label" title="Item consumed or lost: the Pokemon battles as if it holds nothing. Untick to give it back.">
                                                    <input
                                                        type="checkbox"
                                                        checked={pokemon.itemConsumed ?? false}
                                                        onChange={(event) => updateItemConsumed(player, slotIndex, event.target.checked)}
                                                        className="pokemon-editor-item-consumed-input"
                                                    />
                                                    Used
                                                </label>
                                            )}
                                        </div>
                                    </div>
                                    <div className="pokemon-editor-dropdown-grid">
                                        <Label className="pokemon-editor-ability-label">Ability:</Label>
                                        <div className="pokemon-editor-ability-row">
                                            <Select value={pokemon.ability.name} onValueChange={(val) => { updatePokemonAbility(player, slotIndex, val); immediatePatch({ ability_id: val }); }}>
                                                <SelectTrigger className="pokemon-editor-ability-trigger" title="Select Pokemon Ability">
                                                    <SelectValue placeholder="Select Ability" />
                                                </SelectTrigger>
                                                <SelectContent position="popper" side="bottom">
                                                    {pokemon.abilities.map((ability) => (
                                                        <SelectItem key={ability.name} value={ability.name} className="pokemon-editor-ability-option">{ability.name}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            {pokemon.ability.toggle && (
                                                <label className="pokemon-editor-ability-toggle-label" title="Toggle ability effect on/off">
                                                    <input
                                                        type="checkbox"
                                                        title="Toggle ability effect"
                                                        checked={pokemon.ability.toggledOn ?? false}
                                                        onChange={(e) => updateAbilityToggle(player, slotIndex, e.target.checked)}
                                                        className="pokemon-editor-ability-toggle-input"
                                                    />
                                                    Active
                                                </label>
                                            )}
                                        </div>
                                    </div>
                                    <div className="pokemon-editor-dropdown-grid">
                                        <Label className="pokemon-editor-status-label">Status:</Label>
                                        <Select value={pokemon.status.name} onValueChange={(val) => updatePokemonStatus(player, slotIndex, val)}>
                                            <SelectTrigger className="pokemon-editor-status-trigger" title="Select Pokemon Status">
                                                <SelectValue placeholder="Select Status" />
                                            </SelectTrigger>
                                            <SelectContent position="popper" side="bottom">
                                                {Object.keys(statusOptions ?? {}).map((status) => (
                                                    <SelectItem key={status} value={status}>{status}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="pokemon-editor-move-editor-rows">
                                    {pokemon.moveset.map((move, moveIdx) => {
                                        const moveKey = `p${player}-${slotIndex}`;
                                        const isCrit = moveCrits[moveKey]?.[moveIdx] ?? false;
                                        const isZ = moveZPowered[moveKey]?.[moveIdx] ?? false;
                                        const allTypes = ["Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting",
                                            "Poison", "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"];
                                        const isRealMove = !!move.name && move.name !== "None";
                                        const originalMove = isRealMove ? allMoveOptions?.[moveOptionKey(move.name)] : undefined;
                                        const moveType = move.type ?? "Normal";
                                        const typeEdited = originalMove?.type !== undefined && moveType !== originalMove.type;
                                        const hitRange = moveHitRange(move);
                                        const selectedHits = hitRange ? (move.hits ?? defaultMoveHits(move, pokemon) ?? hitRange.minimum) : undefined;
                                        const hitOptions = hitRange
                                            ? Array.from({ length: hitRange.maximum - hitRange.minimum + 1 }, (_, offset) => hitRange.minimum + offset)
                                            : [];
                                        return (
                                            <div key={moveIdx} className="pokemon-editor-move-editor-row">
                                                {hitRange && selectedHits !== undefined && (
                                                    <Select value={String(selectedHits)} onValueChange={(val) => updatePokemonMove(player, slotIndex, moveIdx, { hits: Number(val) })}>
                                                        <SelectTrigger className="pokemon-editor-move-hits-trigger" title={`Move ${moveIdx + 1} Hits`} aria-label={`Move ${moveIdx + 1} Hits`}>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {hitOptions.map((hits) => (
                                                                <SelectItem key={hits} value={String(hits)} className="pokemon-editor-move-category-option">{`×${hits}`}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                )}

                                                <Select value={move.name} onValueChange={(val) => {
                                                    updatePokemonMove(player, slotIndex, moveIdx, { name: val });
                                                    const updatedMoveIds = pokemon.moveset.map((m, i) => i === moveIdx ? (val || '') : (m?.name || ''));
                                                    immediatePatch({ move_ids: updatedMoveIds });
                                                }}>
                                                    <SelectTrigger className="pokemon-editor-move-name-trigger" title={`Move ${moveIdx + 1} Name`}>
                                                        <SelectValue placeholder={`Move ${moveIdx + 1}`} />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="None" className="pokemon-editor-move-none-option">None</SelectItem>
                                                        {moveSelectorOptions.map((m) => (
                                                            <SelectItem
                                                                key={m.name}
                                                                value={m.name}
                                                                className={`pokemon-editor-move-option${m.fromPreEvolution ? " pokemon-editor-move-option-pre-evolution" : ""}`}
                                                            >
                                                                {m.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>

                                                <div className="pokemon-editor-move-base-power-cell">
                                                    {isRealMove ? (
                                                        <MoveBasePowerInput
                                                            key={`${move.name}-${move.basePower ?? 0}`}
                                                            basePower={move.basePower ?? 0}
                                                            edited={Boolean(move.basePowerEdited) && move.basePower !== originalMove?.basePower}
                                                            originalBasePower={originalMove?.basePower}
                                                            moveNumber={moveIdx + 1}
                                                            onCommit={(basePower) => updatePokemonMove(player, slotIndex, moveIdx, { basePower })}
                                                        />
                                                    ) : (move.basePower ?? 0)}
                                                </div>

                                                <Select value={moveType} onValueChange={(val) => updatePokemonMove(player, slotIndex, moveIdx, { type: val })}>
                                                    <SelectTrigger
                                                        className={`pokemon-editor-move-type-trigger${typeEdited ? " pokemon-editor-move-type-trigger-edited" : ""}`}
                                                        title={typeEdited ? `Changed from ${originalMove?.type} (click to change type)` : `Move ${moveIdx + 1} Type (click to change)`}
                                                        aria-label={`Move ${moveIdx + 1} Type`}
                                                    >
                                                        <img
                                                            src={TYPE_ICONS(moveType)}
                                                            alt={`${moveType} type`}
                                                            className="pokemon-editor-move-type-image"
                                                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                                                        />
                                                    </SelectTrigger>
                                                    <SelectContent position="popper" side="bottom" className="pokemon-editor-move-type-content">
                                                        <div className="pokemon-editor-move-type-grid">
                                                            {allTypes.map((t) => (
                                                                <SelectItem key={t} value={t} className="pokemon-editor-move-type-option">
                                                                    <div className="pokemon-editor-move-type-option-wrapper">
                                                                        <img src={TYPE_ICONS(t)} alt="" className="pokemon-editor-move-type-option-image" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                                                                        <span className="pokemon-editor-move-type-option-label">{t}</span>
                                                                    </div>
                                                                </SelectItem>
                                                            ))}
                                                        </div>
                                                    </SelectContent>
                                                </Select>

                                                <Select value={move.category ?? "Physical"} onValueChange={(val) => updatePokemonMove(player, slotIndex, moveIdx, { category: val })}>
                                                    <SelectTrigger className="pokemon-editor-move-category-trigger" title={`Move ${moveIdx + 1} Category`}>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {["Physical", "Special", "Status"].map((cat) => (
                                                            <SelectItem key={cat} value={cat} className="pokemon-editor-move-category-option">{cat}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>

                                                <button
                                                    type="button"
                                                    onClick={() => toggleMoveCrit(moveKey, moveIdx)}
                                                    title="Toggle critical hit"
                                                    className={`pokemon-editor-crit-button ${isCrit ? "pokemon-editor-crit-button-active" : "pokemon-editor-crit-button-inactive"}`}
                                                >
                                                    Crit
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => toggleMoveZ(moveKey, moveIdx)}
                                                    title="Toggle Z-Power"
                                                    className={`pokemon-editor-z-button ${isZ ? "pokemon-editor-z-button-active" : "pokemon-editor-z-button-inactive"}`}
                                                >
                                                    Z
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="pokemon-editor-hazard-grid-bottom">
                        {[
                            { id: "reflect", label: "REFLECT" },
                            { id: "lightScreen", label: "LIGHT SCREEN" },
                            { id: "auroraVeil", label: "AURORA VEIL" },
                            { id: "leechSeed", label: "LEECH SEED" },
                            { id: "tailWind", label: "TAILWIND" },
                            { id: "protect", label: "PROTECT" },
                            { id: "switchingOut", label: "SWITCHING OUT" },
                            { id: "helpingHand", label: "HELPING HAND" },
                            { id: "flowerGift", label: "FLOWER GIFT" },
                            { id: "friendGuard", label: "FRIEND GUARD" },
                        ].map((h) => (
                            <button
                                type="button"
                                key={h.id}
                                onClick={() => toggleHazard(player as 1 | 2, h.id)}
                                title={`Toggle ${h.label}`}
                                className={`pokemon-editor-hazard-button ${hazards[h.id as keyof typeof hazards] ? "pokemon-editor-hazard-button-active" : "pokemon-editor-hazard-button-inactive"}`}
                            >
                                {h.label}
                            </button>
                        ))}
                    </div>

                </CardContent>
            </div>
        </Card>
    )
}
