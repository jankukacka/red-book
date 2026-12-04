// Photos are placed in entry text with Markdown image syntax: ![caption](media:<id>).
// Ids are slugs ([a-z0-9-]), so no escaping is needed inside the parentheses.

const REF = /!\[[^\]\n]*\]\(media:([^)\s]+)\)/g

export function mediaRef(id: string, caption = ''): string {
  return `![${caption.replace(/[[\]\n]/g, ' ')}](media:${id})`
}

/** Ids referenced in the text, in order of first appearance. */
export function referencedMediaIds(text: string | undefined): string[] {
  if (!text) return []
  const ids = [...text.matchAll(REF)].map((m) => m[1])
  return [...new Set(ids)]
}

const REF_WITH_CAPTION = /!\[([^\]\n]*)\]\(media:([^)\s]+)\)/g

/**
 * Captions written in the text (`![caption](media:id)`), by photo id. If a photo is
 * referenced several times, the first non-empty caption wins. Backslash escapes are removed.
 */
export function mediaCaptions(text: string | undefined): Map<string, string> {
  const captions = new Map<string, string>()
  for (const [, alt, id] of (text ?? '').matchAll(REF_WITH_CAPTION)) {
    const caption = alt.replace(/\\(.)/g, '$1').trim()
    if (caption && !captions.has(id)) captions.set(id, caption)
  }
  return captions
}

/**
 * Insert a reference at `cursor` (end of text if undefined). Right after another media
 * reference it joins the same strip (space); mid-line it starts a new paragraph.
 * Returns the new text and the cursor position after the insert.
 */
export function insertMediaRef(
  text: string,
  cursor: number | undefined,
  id: string,
): { text: string; cursor: number } {
  const at = Math.max(0, Math.min(cursor ?? text.length, text.length))
  const before = text.slice(0, at)
  const after = text.slice(at)
  const ref = mediaRef(id)

  let prefix = ''
  if (/\(media:[^)\s]+\)[ \t]*$/.test(before)) prefix = /[ \t]$/.test(before) ? '' : ' '
  else if (before.trim() === '') prefix = ''
  else if (before.endsWith('\n\n')) prefix = ''
  else if (before.endsWith('\n')) prefix = '\n'
  else prefix = '\n\n'

  let suffix = ''
  if (after !== '' && !/^\s/.test(after)) suffix = /^!\[/.test(after) ? ' ' : '\n\n'

  return { text: before + prefix + ref + suffix + after, cursor: (before + prefix + ref).length }
}

/** Remove all references to `id`, tidying the whitespace they leave behind. */
export function removeMediaRefs(text: string, id: string): string {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text
    .replace(new RegExp(`[ \\t]*!\\[[^\\]\\n]*\\]\\(media:${escaped}\\)`, 'g'), '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '')
}
