import { useState } from 'react'
import { sports } from './domain.mjs'
import type { Sport } from './model'
import { SportIcon } from './sport-icons'

export function favorite(value: unknown): Sport | undefined {
  return sports.find(sport => sport === value)
}

export function FavoriteSport({initial}: {initial?: Sport}) {
  const [selected, set] = useState(favorite(initial))
  return <fieldset className="stack compact favorite-sport">
    <legend>Modalidade favorita</legend>
    <input type="hidden" name="favoriteSport" value={selected ?? ''}/>
    <div className="sport-grid">
      {sports.map(sport => <button key={sport} type="button" aria-pressed={sport===selected}
        className={'sport-choice'+(selected===sport?' selected':'')} onClick={()=>set(sport)}>
        <SportIcon sport={sport}/><strong>{sport}</strong>
      </button>)}
    </div>
    {selected && <button className="text-button" type="button" onClick={()=>set(undefined)}>Remover preferência</button>}
  </fieldset>
}
