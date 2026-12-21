export const NEWS_CATEGORIES = ['Platform', 'Patch', 'Event', 'Community'] as const
export type NewsCategory = (typeof NEWS_CATEGORIES)[number]
