/** Only allows same-origin relative paths so `?next=` can't send users to another site. */
export function safeNextPath(value: unknown, fallback = '/') {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value.length > 512 ? fallback : value
}
