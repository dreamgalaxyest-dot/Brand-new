'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ReciprocityItem } from '@/lib/extra-backing'
import { formatDollars } from '@/lib/progression'

const fetcher = (url: string) => fetch(url).then((res) => (res.ok ? res.json() : Promise.reject(new Error('reciprocity failed'))))

/** Prompts a player to back the people who backed them without interest. Dismissal lasts until the supporter list changes. */
export function ReciprocityModal() {
  const { data } = useSWR<{ items: ReciprocityItem[] }>('/api/backing/reciprocity', fetcher, {
    revalidateOnFocus: false,
    refreshInterval: 60000,
  })
  const [dismissedKey, setDismissedKey] = useState<string>()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const items = data?.items ?? []
  const key = items.map((item) => item.backerId).join(',')
  const visible = items.length > 0 && key !== dismissedKey

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (visible && !dialog.open) dialog.showModal()
    if (!visible && dialog.open) dialog.close()
  }, [visible])

  if (!items.length) return null

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="reciprocity-title"
      onClose={() => setDismissedKey(key)}
      className="m-auto w-[min(92vw,32rem)] rounded-2xl border border-border bg-card p-0 text-card-foreground backdrop:bg-background/80 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="reciprocity-title" className="font-display text-lg font-bold text-balance">
              Return the favor
            </h2>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              These backers gave you extra backing with no interest. Back one of their matches to say thanks.
            </p>
          </div>
          <Button size="icon-sm" variant="ghost" onClick={() => dialogRef.current?.close()}>
            <X aria-hidden="true" />
            <span className="sr-only">Close</span>
          </Button>
        </div>

        <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto">
          {items.map((item) => (
            <li key={item.backerId} className="rounded-xl border border-border bg-secondary/30 p-3">
              <p className="text-sm font-medium">
                {item.backerName}{' '}
                <span className="font-normal text-muted-foreground">gave you {formatDollars(item.supportedCents)}</span>
              </p>
              {item.matches.length ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {item.matches.map((match) => (
                    <li key={match.id}>
                      <Link
                        href={`/crowdfund/${match.id}`}
                        onClick={() => dialogRef.current?.close()}
                        className="text-sm text-accent underline-offset-2 hover:underline"
                      >
                        Back {match.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">No open matches right now. Check back soon.</p>
              )}
            </li>
          ))}
        </ul>

        <Button variant="outline" className="self-end" onClick={() => dialogRef.current?.close()}>
          Maybe later
        </Button>
      </div>
    </dialog>
  )
}
