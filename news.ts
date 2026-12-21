import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { HttpError, type SessionUser } from '@/lib/session'
import { requireStaffRole } from '@/lib/roles'

import { NEWS_CATEGORIES, type NewsCategory } from '@/lib/news-categories'

export { NEWS_CATEGORIES, type NewsCategory }

/** Firestore document `news/{id}`. */
export type NewsPost = {
  id: string
  title: string
  summary: string
  body: string
  category: NewsCategory
  published: boolean
  authorName: string
  createdAt: string
  publishedAt: string | null
}

export type NewsInput = { title: string; summary: string; body: string; category: string; published: boolean }

function fromDoc(id: string, d: FirebaseFirestore.DocumentData): NewsPost {
  return {
    id,
    title: String(d.title ?? ''),
    summary: String(d.summary ?? ''),
    body: String(d.body ?? ''),
    category: (NEWS_CATEGORIES as readonly string[]).includes(d.category) ? d.category : 'Platform',
    published: d.published === true,
    authorName: String(d.authorName ?? ''),
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
    publishedAt: d.publishedAt?.toDate?.().toISOString() ?? null,
  }
}

export async function listPublishedNews(limit = 20): Promise<NewsPost[]> {
  if (!isFirebaseConfigured()) return []
  try {
    // Filtering and ordering on different fields needs a composite index, so sort the published set here.
    const snap = await firestore().collection('news').where('published', '==', true).get()
    return snap.docs
      .map((doc) => fromDoc(doc.id, doc.data()))
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
      .slice(0, limit)
  } catch (error) {
    console.error('[news] list failed', error)
    return []
  }
}

/** Drafts and published posts together, for the CMS editor. */
export async function listAllNews(limit = 100): Promise<NewsPost[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await firestore().collection('news').orderBy('createdAt', 'desc').limit(limit).get()
    return snap.docs.map((doc) => fromDoc(doc.id, doc.data()))
  } catch (error) {
    console.error('[news] admin list failed', error)
    return []
  }
}

export function validateNewsInput(raw: Record<string, unknown>): NewsInput {
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '')
  const title = text('title')
  const summary = text('summary')
  const body = text('body')
  const category = text('category')
  if (title.length < 3 || title.length > 120) throw new HttpError(400, 'Title must be 3-120 characters.')
  if (summary.length < 10 || summary.length > 280) throw new HttpError(400, 'Summary must be 10-280 characters.')
  if (body.length > 10000) throw new HttpError(400, 'Body is too long.')
  if (!(NEWS_CATEGORIES as readonly string[]).includes(category)) throw new HttpError(400, 'Choose a valid category.')
  return { title, summary, body, category, published: raw.published === true }
}

export async function saveNews(user: SessionUser, id: string | null, input: NewsInput): Promise<string> {
  await requireStaffRole(user, 'news')
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const col = firestore().collection('news')
  const now = new Date()
  if (!id) {
    const ref = await col.add({
      ...input,
      authorId: user.id,
      authorName: user.name,
      createdAt: now,
      updatedAt: now,
      publishedAt: input.published ? now : null,
    })
    return ref.id
  }
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new HttpError(400, 'Invalid post.')
  const ref = col.doc(id)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Post not found.')
  const wasPublished = snap.data()?.published === true
  await ref.update({
    ...input,
    updatedAt: now,
    publishedAt: input.published ? (wasPublished ? (snap.data()?.publishedAt ?? now) : now) : null,
  })
  return id
}

export async function deleteNews(user: SessionUser, id: string): Promise<void> {
  await requireStaffRole(user, 'news')
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new HttpError(400, 'Invalid post.')
  await firestore().collection('news').doc(id).delete()
}
