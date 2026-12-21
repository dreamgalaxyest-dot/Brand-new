import { cn } from '@/lib/utils'
import type { NewsCategory, NewsPost } from '@/lib/news'

const categoryStyles: Record<NewsCategory, string> = {
  Patch: 'text-accent bg-accent/10',
  Event: 'text-destructive bg-destructive/10',
  Platform: 'text-violet-300 bg-primary/15',
  Community: 'text-gold bg-gold/10',
}

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''

export function NewsList({ items, detailed = false }: { items: NewsPost[]; detailed?: boolean }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No news has been published yet.</p>
  }
  return (
    <ul className="flex flex-col divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="py-4 first:pt-0 last:pb-0">
          <article>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className={cn('rounded px-1.5 py-0.5 font-semibold', categoryStyles[item.category])}>
                {item.category}
              </span>
              <time dateTime={item.publishedAt ?? undefined}>{formatDate(item.publishedAt ?? item.createdAt)}</time>
              {item.authorName ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{item.authorName}</span>
                </>
              ) : null}
            </div>
            <h3 className={cn('mt-2 font-semibold text-balance', detailed ? 'text-lg' : 'text-sm')}>{item.title}</h3>
            {detailed ? <p className="mt-1 text-sm text-pretty text-muted-foreground">{item.summary}</p> : null}
            {detailed && item.body ? <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{item.body}</p> : null}
          </article>
        </li>
      ))}
    </ul>
  )
}
