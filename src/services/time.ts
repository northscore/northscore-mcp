/** ISO 8601 UTC timestamp without milliseconds, like the website's app API. */
export function isoNow(now: Date = new Date()): string {
  return now.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
