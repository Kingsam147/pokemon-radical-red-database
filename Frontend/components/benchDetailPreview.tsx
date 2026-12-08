"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"

import { Pokemon, PokemonMove, PokemonStats } from "@/lib/utils/types.ts"
import { getStatusStyle } from "@/lib/utils/formatters.ts"
import { ITEM_SPRITE, TYPE_SPRITES, FEMALE_POKEMON_SPRITES } from "@/lib/utils/sprites"
import "./benchDetailPreview.css"

const STAGE_STATS: (keyof PokemonStats)[] = ["Atk", "Def", "SpA", "SpD", "Spe"]

const CATEGORY_LABEL: Record<string, string> = { Physical: "Phys", Special: "Spec", Status: "Status" }

const healthClass = (pokemon: Pokemon) => {
  const ratio = pokemon.currentHp / pokemon.maxHp
  if (ratio > 0.5) return "bench-detail-hp-fill bench-detail-hp-high"
  if (ratio > 0.2) return "bench-detail-hp-fill bench-detail-hp-medium"
  return "bench-detail-hp-fill bench-detail-hp-low"
}

const natureEffect = (pokemon: Pokemon) => {
  const nature = pokemon.nature
  if (!nature || nature.increase === nature.decrease) return "neutral"
  return `+${nature.increase} −${nature.decrease}`
}

const isEmptyMove = (move: PokemonMove | undefined) => !move || !move.name || move.name === "None"

function MoveRow({ move }: { move: PokemonMove | undefined }) {
  if (!move || isEmptyMove(move)) return <li className="bench-detail-move bench-detail-move-empty">—</li>
  return (
    <li className="bench-detail-move">
      {move.type && <img className="bench-detail-move-type" src={TYPE_SPRITES(move.type)} alt={`${move.type} type`} />}
      <span className="bench-detail-move-name">{move.name}</span>
      {move.basePower ? <span className="bench-detail-move-power">{move.basePower}</span> : null}
      {move.category && <span className="bench-detail-move-category">{CATEGORY_LABEL[move.category] ?? move.category}</span>}
    </li>
  )
}

function DetailCard({ pokemon }: { pokemon: Pokemon }) {
  const isFainted = pokemon.status.name === "Fainted" || pokemon.currentHp <= 0
  const hpPercent = Math.round((pokemon.currentHp / pokemon.maxHp) * 100)
  const itemName = pokemon.item?.name ?? "None"
  const changedStages = STAGE_STATS.filter(stat => (pokemon.statBoosts?.[stat] ?? 0) !== 0)
  const moves = [0, 1, 2, 3].map(index => pokemon.moveset?.[index])

  return (
    <article className={isFainted ? "bench-detail-card bench-detail-card-fainted" : "bench-detail-card"} aria-label={`${pokemon.name} details`}>
      <header className="bench-detail-header">
        <img
          className="bench-detail-sprite"
          src={(pokemon.gender === "F" && pokemon.femaleSprite) ? FEMALE_POKEMON_SPRITES(pokemon.ID) : pokemon.sprite}
          alt=""
        />
        <span className="bench-detail-name">{pokemon.name}</span>
        <span className="bench-detail-level">Lv.{pokemon.level}</span>
        {pokemon.status.name !== "Healthy" && (
          <span className={`bench-detail-status ${getStatusStyle(pokemon.status.name)}`}>{pokemon.status.name}</span>
        )}
      </header>

      <div className="bench-detail-hp-row">
        <div className="bench-detail-hp-track" role="meter" aria-label="HP" aria-valuemin={0} aria-valuemax={pokemon.maxHp} aria-valuenow={pokemon.currentHp}>
          <div className={healthClass(pokemon)} style={{ "--health-width": `${hpPercent}%` } as React.CSSProperties} />
        </div>
        <span className="bench-detail-hp-text">{pokemon.currentHp}/{pokemon.maxHp} ({hpPercent}%)</span>
      </div>

      <dl className="bench-detail-facts">
        <dt>Nature</dt>
        <dd>{pokemon.nature?.name ?? "None"} <span className="bench-detail-muted">{natureEffect(pokemon)}</span></dd>
        <dt>Item</dt>
        <dd className="bench-detail-item">
          {itemName !== "None" && <img className="bench-detail-item-sprite" src={ITEM_SPRITE(itemName)} alt="" />}
          <span className={pokemon.itemConsumed ? "bench-detail-item-used-name" : undefined}>{itemName}</span>
          {pokemon.itemConsumed && <span className="bench-detail-used-tag">Used</span>}
        </dd>
        <dt>Ability</dt>
        <dd>{pokemon.ability?.name ?? "None"}</dd>
      </dl>

      {changedStages.length > 0 && (
        <ul className="bench-detail-stages" aria-label="Stat stages">
          {changedStages.map(stat => {
            const stage = pokemon.statBoosts![stat]!
            return (
              <li key={stat} className={stage > 0 ? "bench-detail-stage bench-detail-stage-up" : "bench-detail-stage bench-detail-stage-down"}>
                {stat} {stage > 0 ? `+${stage}` : `−${-stage}`}
              </li>
            )
          })}
        </ul>
      )}

      <ul className="bench-detail-moves" aria-label="Moves">
        {moves.map((move, index) => <MoveRow key={index} move={move} />)}
      </ul>
    </article>
  )
}

export default function BenchDetailPreview({ bench }: { bench: (Pokemon | null)[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const benched = bench.filter((pokemon): pokemon is Pokemon => pokemon !== null)

  return (
    <section className="bench-detail">
      <button
        type="button"
        className="bench-detail-toggle"
        aria-expanded={isOpen}
        aria-controls="bench-detail-panel"
        onClick={() => setIsOpen(open => !open)}
      >
        <ChevronDown className={isOpen ? "bench-detail-chevron bench-detail-chevron-open" : "bench-detail-chevron"} aria-hidden="true" />
        {isOpen ? "Hide bench details" : "Show bench details"}
      </button>
      {isOpen && (
        <div id="bench-detail-panel" className="bench-detail-panel">
          {benched.length === 0
            ? <p className="bench-detail-empty">No Pokemon on the bench.</p>
            : benched.map((pokemon, index) => <DetailCard key={`${pokemon.boxKey ?? pokemon.ID}-${index}`} pokemon={pokemon} />)}
        </div>
      )}
    </section>
  )
}
