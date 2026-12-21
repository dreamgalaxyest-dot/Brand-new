'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createLoungeAction } from '@/app/actions/phase2'
import type { ActionState } from '@/app/actions/phase1'
import { Button } from '@/components/ui/button'
import { OTHER_GAME, formatsForGame, gamesInCategory, type CategoryId } from '@/lib/game-catalog'
import { MATCH_FORMATS } from '@/lib/progression'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function LoungeCreateForm({ category }: { category: CategoryId }) {
  const router = useRouter()
  const games = gamesInCategory(category)
  const [gameId, setGameId] = useState(games[0]?.id ?? OTHER_GAME)
  const [state, action, pending] = useActionState<ActionState, FormData>(createLoungeAction, {})

  const game = games.find((g) => g.id === gameId)
  const allowed = formatsForGame(gameId)

  useEffect(() => {
    if (state.ok && state.id) router.push(`/lounges/${category}/${state.id}`)
  }, [state, category, router])

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="category" value={category} />
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Lounge name</span>
        <input name="name" required minLength={3} maxLength={50} placeholder="Late-night 1v1 runs" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Game</span>
        <select name="gameId" value={gameId} onChange={(e) => setGameId(e.target.value)} className={fieldClass}>
          {games.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
          <option value={OTHER_GAME}>Another game</option>
        </select>
      </label>
      {gameId === OTHER_GAME ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Game title</span>
          <input name="gameTitle" required maxLength={50} placeholder="Game title" className={fieldClass} />
        </label>
      ) : null}
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Edition / version</span>
        <input
          key={gameId}
          name="edition"
          required
          maxLength={40}
          list="lounge-editions"
          defaultValue={game?.editions[0] ?? ''}
          placeholder="NBA 2K27"
          className={fieldClass}
        />
        <datalist id="lounge-editions">
          {game?.editions.map((edition) => <option key={edition} value={edition} />)}
        </datalist>
      </label>
      <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Supported match formats</legend>
        <div className="flex flex-wrap gap-2">
          {MATCH_FORMATS.map((format) => {
            const supported = allowed.includes(format.id)
            return (
              <label
                key={format.id}
                className="flex items-center gap-2 rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm has-[:disabled]:opacity-40"
              >
                <input
                  key={`${gameId}-${format.id}`}
                  type="checkbox"
                  name="formats"
                  value={format.id}
                  defaultChecked={supported}
                  disabled={!supported}
                  className="size-4 accent-primary"
                />
                {format.label}
              </label>
            )
          })}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Description (optional)</span>
        <textarea name="description" rows={2} maxLength={240} placeholder="Who this lounge is for, skill level, schedule" className={fieldClass} />
      </label>
      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        {state.error ? (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="px-5">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Create lounge
        </Button>
      </div>
    </form>
  )
}
