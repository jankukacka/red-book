// @vitest-environment jsdom
import DOMPurify from 'dompurify'
import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './markdown'

describe('renderMarkdown', () => {
  it('runs with an active sanitizer (otherwise DOMPurify passes input through)', () => {
    expect(DOMPurify.isSupported).toBe(true)
    expect(DOMPurify.sanitize('<b onclick="x()">b</b>')).toBe('<b>b</b>')
  })

  it('renders basic markdown', () => {
    const html = renderMarkdown('Climbed **1200 m** today.\n\n- tired\n- happy')
    expect(html).toContain('<strong>1200 m</strong>')
    expect(html).toContain('<li>tired</li>')
  })

  it('escapes raw HTML', () => {
    const html = renderMarkdown('<script>alert(1)</script><img src=x onerror=alert(1)>')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
  })

  it('drops javascript: links', () => {
    const html = renderMarkdown('[click](javascript:alert(1))')
    expect(html).not.toMatch(/href="javascript:/i)
  })

  it('opens links in a new tab', () => {
    const html = renderMarkdown('[map](https://example.com)')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
  })

  it('does not load remote images', () => {
    expect(renderMarkdown('![x](https://tracker.example/p.gif)')).not.toContain('<img')
  })
})
