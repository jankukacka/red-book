import { describe, expect, it } from 'vitest'
import {
  insertMediaRef,
  mediaCaptions,
  mediaRef,
  referencedMediaIds,
  removeMediaRefs,
} from './mediaRefs'

describe('mediaCaptions', () => {
  it('maps ids to the first non-empty caption', () => {
    const text = 'Start ![](media:a) ![Summit \\*finally\\*](media:b)\n\n![  ](media:a) ![Lake](media:a)'
    expect([...mediaCaptions(text)]).toEqual([
      ['b', 'Summit *finally*'],
      ['a', 'Lake'],
    ])
    expect(mediaCaptions(undefined).size).toBe(0)
  })
})

describe('referencedMediaIds', () => {
  it('finds ids in order, once each', () => {
    const text = 'Hi ![a](media:p1) ![](media:p2)\n\n![x](https://e.com/i.jpg) ![b](media:p1)'
    expect(referencedMediaIds(text)).toEqual(['p1', 'p2'])
    expect(referencedMediaIds(undefined)).toEqual([])
  })
})

describe('mediaRef', () => {
  it('keeps captions from breaking the syntax', () => {
    expect(mediaRef('p1', 'a [b]\nc')).toBe('![a  b  c](media:p1)')
  })
})

describe('insertMediaRef', () => {
  const ref = '![](media:p2)'

  it('inserts into empty text and at the end by default', () => {
    expect(insertMediaRef('', undefined, 'p2')).toEqual({ text: ref, cursor: ref.length })
    expect(insertMediaRef('Day one.', undefined, 'p2').text).toBe(`Day one.\n\n${ref}`)
  })

  it('joins the strip right after another photo', () => {
    expect(insertMediaRef('![](media:p1)', undefined, 'p2').text).toBe(`![](media:p1) ${ref}`)
    expect(insertMediaRef('![](media:p1) ', undefined, 'p2').text).toBe(`![](media:p1) ${ref}`)
  })

  it('starts a new paragraph mid-text and keeps text after it apart', () => {
    const r = insertMediaRef('Before.After.', 7, 'p2')
    expect(r.text).toBe(`Before.\n\n${ref}\n\nAfter.`)
    expect(r.text.slice(0, r.cursor)).toBe(`Before.\n\n${ref}`)
  })

  it('respects existing line breaks', () => {
    expect(insertMediaRef('Para.\n\n', undefined, 'p2').text).toBe(`Para.\n\n${ref}`)
    expect(insertMediaRef('Line.\n', undefined, 'p2').text).toBe(`Line.\n\n${ref}`)
  })

  it('joins a following photo with a space', () => {
    expect(insertMediaRef('![](media:p1)', 0, 'p2').text).toBe(`${ref} ![](media:p1)`)
  })
})

describe('removeMediaRefs', () => {
  it('removes references and tidies whitespace', () => {
    expect(removeMediaRefs('A\n\n![x](media:p1)\n\nB', 'p1')).toBe('A\n\nB')
    expect(removeMediaRefs('![](media:p0) ![](media:p1) ![](media:p2)', 'p1')).toBe(
      '![](media:p0) ![](media:p2)',
    )
    expect(removeMediaRefs('![](media:p1)\n\nText', 'p1')).toBe('Text')
  })

  it('does not touch other ids sharing a prefix', () => {
    expect(removeMediaRefs('![](media:p1-2)', 'p1')).toBe('![](media:p1-2)')
  })
})
