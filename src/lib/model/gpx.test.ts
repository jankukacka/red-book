// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { GpxParseError, parseGpx } from './gpx'

const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>Day 1: Into the hills</name><author><name>Someone</name></author></metadata>
  <trk>
    <name>Track name</name>
    <trkseg>
      <trkpt lat="50.0" lon="14.0"><ele>200</ele><time>2024-06-01T08:00:00Z</time></trkpt>
      <trkpt lat="50.01" lon="14.0"><ele>210.5</ele><time>2024-06-01T08:05:00Z</time></trkpt>
    </trkseg>
    <trkseg>
      <trkpt lat="50.02" lon="14.01"/>
      <trkpt lat="bad" lon="14.01"/>
    </trkseg>
    <trkseg></trkseg>
  </trk>
</gpx>`

describe('parseGpx', () => {
  it('reads segments, elevation and time', () => {
    const track = parseGpx(GPX)
    expect(track.segments).toHaveLength(2)
    expect(track.segments[0][0]).toEqual({
      lat: 50,
      lon: 14,
      ele: 200,
      time: Date.parse('2024-06-01T08:00:00Z'),
    })
    expect(track.segments[0][1].ele).toBe(210.5)
    expect(track.segments[1]).toEqual([{ lat: 50.02, lon: 14.01 }])
  })

  it('prefers metadata name over track name', () => {
    expect(parseGpx(GPX).name).toBe('Day 1: Into the hills')
  })

  it('falls back to track name', () => {
    const xml = `<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Morning ride</name>
      <trkseg><trkpt lat="1" lon="2"/></trkseg></trk></gpx>`
    expect(parseGpx(xml).name).toBe('Morning ride')
  })

  it('reads routes', () => {
    const xml = `<gpx><rte><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2"/></rte></gpx>`
    expect(parseGpx(xml).segments).toEqual([
      [
        { lat: 1, lon: 2 },
        { lat: 1.1, lon: 2 },
      ],
    ])
  })

  it('rejects non-GPX and empty input', () => {
    expect(() => parseGpx('<kml></kml>')).toThrow(GpxParseError)
    expect(() => parseGpx('not xml <<<')).toThrow(GpxParseError)
    expect(() => parseGpx('<gpx><trk><trkseg/></trk></gpx>')).toThrow(/no track points/)
  })
})
