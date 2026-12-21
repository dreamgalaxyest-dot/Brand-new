'use client'

import { useActionState, useTransition } from 'react'
import { Check, Loader2, Trash2 } from 'lucide-react'
import { deleteNewsAction, saveNewsAction, type ActionState } from '@/app/actions/phase1'
import { Button } from '@/components/ui/button'
import { NEWS_CATEGORIES } from '@/lib/news-categories'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export type EditablePost = {
  id: string
  title: string
  summary: string
  body: string
  category: string
  published: boolean
}

/** Create form when `post` is omitted; edit-in-place form otherwise. */
export function NewsEditor({ post }: { post?: EditablePost }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveNewsAction.bind(null, post?.id ?? null), {})
  const [deleting, startDelete] = useTransition()

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Headline</span>
        <input name="title" defaultValue={post?.title} required maxLength={120} className={fieldClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Category</span>
          <select name="category" defaultValue={post?.category ?? NEWS_CATEGORIES[0]} className={fieldClass}>
            {NEWS_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pt-5 text-sm">
          <input type="checkbox" name="published" defaultChecked={post?.published ?? false} className="size-4 accent-primary" />
          Published (visible to everyone)
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Summary</span>
        <textarea name="summary" defaultValue={post?.summary} required rows={2} maxLength={280} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Body</span>
        <textarea name="body" defaultValue={post?.body} rows={6} maxLength={8000} className={fieldClass} />
      </label>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {state.error ? (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        ) : null}
        {state.ok && !pending ? (
          <span role="status" className="flex items-center gap-1 text-sm text-success">
            <Check className="size-4" aria-hidden="true" />
            Saved
          </span>
        ) : null}
        {post ? (
          <Button
            type="button"
            variant="outline"
            disabled={deleting}
            onClick={() => {
              if (window.confirm('Delete this post permanently?')) startDelete(() => void deleteNewsAction(post.id))
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {post ? 'Save changes' : 'Create post'}
        </Button>
      </div>
    </form>
  )
}
