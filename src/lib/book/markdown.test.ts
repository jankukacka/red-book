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

  it('does not load remote images; shows their alt text instead', () => {
    const html = renderMarkdown('![a pixel](https://tracker.example/p.gif)')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('tracker.example')
    expect(html).toContain('a pixel')
  })

  it('renders media references as src-less placeholders', () => {
    const html = renderMarkdown('![Lunch](media:img-1) ![](media:img-2)')
    expect(html).toContain('<img class="media" data-media-id="img-1" alt="Lunch">')
    expect(html).toContain('data-media-id="img-2"')
    expect(html).not.toMatch(/src=/)
  })

  it('escapes odd media ids and captions', () => {
    const html = renderMarkdown('![<b>x</b>](media:a"onerror="alert(1))')
    expect(html).not.toContain('onerror="alert')
    expect(html).not.toContain('<b>')
  })
})
