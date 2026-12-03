import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'

// Raw HTML off: diary text comes from other people's bundles.
// Images off until media lands (slice 4): `![x](media:id)` will be handled then;
// remote image URLs would otherwise leak the reader's IP to arbitrary hosts.
const md = new MarkdownIt({ html: false, linkify: true, typographer: true }).disable('image')

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
})

/** Markdown → sanitized HTML, safe for {@html}. */
export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(md.render(source), { ADD_ATTR: ['target'] })
}
