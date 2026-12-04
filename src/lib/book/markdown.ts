import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'

// Raw HTML off: diary text comes from other people's bundles.
const md = new MarkdownIt({ html: false, linkify: true, typographer: true })

// Images: only `media:<id>` references to the entry's own photos. They render as an
// <img> placeholder without src; the book fills in thumbnails (see EntryText.svelte).
// Any other image (remote URL) renders as its alt text, so a bundle can't make readers
// load from arbitrary hosts.
md.renderer.rules.image = (tokens, idx, _options, env, self) => {
  const token = tokens[idx]
  const src = String(token.attrGet('src') ?? '')
  const alt = self.renderInlineAsText(token.children ?? [], _options, env)
  const escape = md.utils.escapeHtml
  if (src.startsWith('media:')) {
    const id = src.slice('media:'.length)
    return `<img class="media" data-media-id="${escape(id)}" alt="${escape(alt)}">`
  }
  return alt ? `<span class="blocked-image">${escape(alt)}</span>` : ''
}

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
  // Belt and braces: our images never carry a src from the text.
  if (node.tagName === 'IMG') {
    node.removeAttribute('src')
    node.removeAttribute('srcset')
  }
})

/** Markdown → sanitized HTML, safe for {@html}. */
export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(md.render(source), { ADD_ATTR: ['target'] })
}
