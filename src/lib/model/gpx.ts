import type { Track, TrackPoint } from './types'

export class GpxParseError extends Error {
  override name = 'GpxParseError'
}

/** Parse GPX 1.0/1.1 text. Tracks (trk/trkseg) and routes (rte) become segments. */
export function parseGpx(xml: string): Track {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new GpxParseError('File is not valid XML.')
  }
  const root = doc.documentElement
  if (root.localName !== 'gpx') {
    throw new GpxParseError('File is not a GPX document.')
  }

  const segments: TrackPoint[][] = []
  for (const seg of byName(root, 'trkseg')) segments.push(readPoints(seg, 'trkpt'))
  for (const rte of byName(root, 'rte')) segments.push(readPoints(rte, 'rtept'))

  const nonEmpty = segments.filter((s) => s.length > 0)
  if (nonEmpty.length === 0) {
    throw new GpxParseError('GPX contains no track points.')
  }

  return { name: readName(root), segments: nonEmpty }
}

/** Descendants by local name, ignoring namespaces (GPX 1.0, 1.1, or prefixed). */
function byName(el: Element, localName: string): Element[] {
  const found: Element[] = []
  const walk = (node: Element) => {
    for (const c of Array.from(node.children)) {
      if (c.localName === localName) found.push(c)
      else walk(c)
    }
  }
  walk(el)
  return found
}

function child(el: Element, localName: string): Element | undefined {
  return Array.from(el.children).find((c) => c.localName === localName)
}

function childText(el: Element, localName: string): string | undefined {
  const text = child(el, localName)?.textContent?.trim()
  return text ? text : undefined
}

function readPoints(parent: Element, pointName: string): TrackPoint[] {
  const points: TrackPoint[] = []
  for (const el of byName(parent, pointName)) {
    const lat = Number.parseFloat(el.getAttribute('lat') ?? '')
    const lon = Number.parseFloat(el.getAttribute('lon') ?? '')
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue

    const point: TrackPoint = { lon, lat }
    const ele = Number.parseFloat(childText(el, 'ele') ?? '')
    if (Number.isFinite(ele)) point.ele = ele
    const time = Date.parse(childText(el, 'time') ?? '')
    if (Number.isFinite(time)) point.time = time
    points.push(point)
  }
  return points
}

function readName(root: Element): string | undefined {
  const metadata = child(root, 'metadata')
  const fromMetadata = metadata && childText(metadata, 'name')
  if (fromMetadata) return fromMetadata
  for (const tag of ['trk', 'rte']) {
    const el = child(root, tag)
    const name = el && childText(el, 'name')
    if (name) return name
  }
  return undefined
}
