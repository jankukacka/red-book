/** Build a GPX 1.1 document from recorded streams (e.g. from the Strava API). */
export interface GpxStreams {
  name: string
  /** [lat, lon] pairs. */
  latlng: [number, number][]
  /** Epoch ms of the first point; `time` offsets are added to it. */
  startTime?: number
  /** Seconds since the start, one per point. */
  time?: number[]
  /** Metres, one per point. */
  altitude?: number[]
}

export function buildGpx({ name, latlng, startTime, time, altitude }: GpxStreams): string {
  const withTime = startTime !== undefined && time !== undefined && time.length === latlng.length
  const withEle = altitude !== undefined && altitude.length === latlng.length
  const points = latlng.map(([lat, lon], i) => {
    const ele = withEle && Number.isFinite(altitude[i]) ? `<ele>${altitude[i]}</ele>` : ''
    const t = withTime ? `<time>${new Date(startTime + time[i] * 1000).toISOString()}</time>` : ''
    return `<trkpt lat="${lat}" lon="${lon}">${ele}${t}</trkpt>`
  })
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<gpx version="1.1" creator="Red Book" xmlns="http://www.topografix.com/GPX/1/1">\n` +
    `<trk><name>${escapeXml(name)}</name><trkseg>\n${points.join('\n')}\n</trkseg></trk>\n</gpx>\n`
  )
}

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
