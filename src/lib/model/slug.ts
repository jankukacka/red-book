/** "Day 1: Prachatice – Kvilda" → "day-1-prachatice-kvilda". Safe for file names and ids. */
export function slugify(text: string, maxLength = 60): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, maxLength)
    .replace(/^-+|-+$/g, '')
}

/** slugify(base), made unique against `taken` by appending -2, -3, … */
export function uniqueSlug(base: string, taken: Iterable<string>, fallback = 'entry'): string {
  const used = new Set(taken)
  const slug = slugify(base) || fallback
  if (!used.has(slug)) return slug
  for (let i = 2; ; i++) {
    const candidate = `${slug}-${i}`
    if (!used.has(candidate)) return candidate
  }
}
