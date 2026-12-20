// The API stores times in UTC without a timezone suffix. Read them as UTC, not as the browser's local time.
export function parseServerDate(value) {
  if (!value) return null
  const s = String(value)
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`)
}
