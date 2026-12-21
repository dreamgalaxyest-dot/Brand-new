import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import type { NotificationType } from '@/lib/db/schema'
import { getPrefsMany } from '@/lib/user-settings'

export type { NotificationType }

export type NotificationItem = {
  id: string
  type: NotificationType
  title: string
  message: string
  link: string | null
  read: boolean
  createdAt: string
}

export type NotificationFeed = { notifications: NotificationItem[]; unreadCount: number }

export type NewNotification = {
  userId: string
  type: NotificationType
  title: string
  message: string
  link?: string | null
}

const LIST_LIMIT = 30
const UNREAD_CAP = 100

/** Types that follow an in-app preference. Cancellations, refunds, membership and system notices always deliver. */
const PREF_FOR_TYPE: Partial<Record<NotificationType, 'matchAlerts' | 'payouts' | 'announcements'>> = {
  match_alert: 'matchAlerts',
  match_invite: 'matchAlerts',
  auto_match: 'matchAlerts',
  match_status: 'matchAlerts',
  payout: 'payouts',
  announcement: 'announcements',
}

/** Firestore `users/{userId}/notifications/{id}`: one subcollection per user keeps every query single-field indexed. */
const feed = (userId: string) => firestore().collection('users').doc(userId).collection('notifications')

function toItem(doc: FirebaseFirestore.QueryDocumentSnapshot): NotificationItem {
  const d = doc.data()
  return {
    id: doc.id,
    type: d.type,
    title: String(d.title ?? ''),
    message: String(d.message ?? ''),
    link: typeof d.link === 'string' ? d.link : null,
    read: d.read === true,
    createdAt: d.createdAt?.toDate?.().toISOString() ?? new Date().toISOString(),
  }
}

/** Writes in batches, skipping users who turned that category off. Never throws into the caller's flow. */
export async function createNotifications(items: NewNotification[]): Promise<number> {
  if (!items.length || !isFirebaseConfigured()) return 0
  try {
    const prefs = await getPrefsMany([...new Set(items.map((i) => i.userId))]).catch(() => new Map())
    const rows = items.filter((i) => {
      const key = PREF_FOR_TYPE[i.type]
      return !key || (prefs.get(i.userId)?.inApp[key] ?? true)
    })
    const db = firestore()
    const now = new Date()
    for (let i = 0; i < rows.length; i += 400) {
      const batch = db.batch()
      for (const n of rows.slice(i, i + 400)) {
        batch.create(feed(n.userId).doc(), {
          userId: n.userId,
          type: n.type,
          title: n.title.slice(0, 120),
          message: n.message.slice(0, 500),
          link: n.link ?? null,
          read: false,
          createdAt: now,
        })
      }
      await batch.commit()
    }
    return rows.length
  } catch (error) {
    console.error('[notifications] create failed', error)
    return 0
  }
}

export async function listNotifications(userId: string, limit = LIST_LIMIT): Promise<NotificationFeed> {
  if (!isFirebaseConfigured()) return { notifications: [], unreadCount: 0 }
  const [rows, unread] = await Promise.all([
    feed(userId).orderBy('createdAt', 'desc').limit(limit).get(),
    feed(userId).where('read', '==', false).count().get(),
  ])
  return { notifications: rows.docs.map(toItem), unreadCount: unread.data().count }
}

/**
 * Live feed for the signed-in user: Firestore `onSnapshot` on the newest notifications plus the unread set.
 * `onChange` fires whenever either changes. Returns an unsubscribe function.
 */
export function subscribeNotifications(userId: string, onChange: (feed: NotificationFeed) => void, onError: (error: Error) => void): () => void {
  let latest: NotificationItem[] | null = null
  let unread: number | null = null
  const emit = () => {
    if (latest && unread !== null) onChange({ notifications: latest, unreadCount: unread })
  }
  const offList = feed(userId)
    .orderBy('createdAt', 'desc')
    .limit(LIST_LIMIT)
    .onSnapshot((snap) => {
      latest = snap.docs.map(toItem)
      emit()
    }, onError)
  const offUnread = feed(userId)
    .where('read', '==', false)
    .limit(UNREAD_CAP)
    .onSnapshot((snap) => {
      unread = snap.size
      emit()
    }, onError)
  return () => {
    offList()
    offUnread()
  }
}

export async function markNotificationRead(userId: string, id: string): Promise<boolean> {
  const ref = feed(userId).doc(id)
  const snap = await ref.get()
  if (!snap.exists) return false
  if (snap.data()?.read !== true) await ref.update({ read: true, readAt: new Date() })
  return true
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const unread = await feed(userId).where('read', '==', false).limit(UNREAD_CAP * 5).get()
  const db = firestore()
  const now = new Date()
  for (let i = 0; i < unread.docs.length; i += 400) {
    const batch = db.batch()
    for (const doc of unread.docs.slice(i, i + 400)) batch.update(doc.ref, { read: true, readAt: now })
    await batch.commit()
  }
  return unread.size
}

/** Removes a deleted account's feed. */
export async function deleteNotificationsFor(userId: string): Promise<void> {
  if (!isFirebaseConfigured()) return
  await firestore().recursiveDelete(feed(userId))
}
