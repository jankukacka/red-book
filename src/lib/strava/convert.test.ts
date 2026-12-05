// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { parseGpx } from '../model/gpx'
import { StravaError, type StravaActivity } from './api'
import { activityToGpx, appendPhotoStrip, descriptionToText, photoMeta, photoUrl } from './convert'

const activity: StravaActivity = {
  id: 1,
  name: 'Morning ride',
  start_date: '2026-06-14T08:00:00Z',
  distance: 1000,
}

describe('activityToGpx', () => {
  it('turns streams into a timed GPX', () => {
    const gpx = activityToGpx(activity, {
      latlng: [[48.9, 13.8], [48.91, 13.81]],
      time: [0, 30],
      altitude: [400, 405],
    })
    const track = parseGpx(gpx)
    expect(track.name).toBe('Morning ride')
    expect(track.segments[0][1].time).toBe(Date.UTC(2026, 5, 14, 8, 0, 30))
  })

  it('rejects activities without GPS', () => {
    expect(() => activityToGpx(activity, {})).toThrow(StravaError)
    expect(() => activityToGpx(activity, { latlng: [[1, 2]] })).toThrow(StravaError)
  })
})

describe('descriptionToText', () => {
  it('keeps line breaks and drops empty descriptions', () => {
    expect(descriptionToText(null)).toBeUndefined()
    expect(descriptionToText('  \n ')).toBeUndefined()
    expect(descriptionToText('Line 1\nLine 2\n\nNew paragraph')).toBe('Line 1  \nLine 2\n\nNew paragraph')
  })
})

describe('photos', () => {
  it('picks the largest url', () => {
    expect(photoUrl({ urls: { '256': 'a', '2048': 'b', '1024': 'c' } })).toBe('b')
    expect(photoUrl({})).toBeUndefined()
  })

  it('reads location and time', () => {
    expect(photoMeta({ location: [48.9, 13.8], created_at: '2026-06-14T09:00:00Z' })).toEqual({
      gps: { lat: 48.9, lon: 13.8 },
      time: Date.UTC(2026, 5, 14, 9),
    })
    expect(photoMeta({ location: null })).toEqual({})
  })

  it('appends a strip with captions after the text', () => {
    expect(appendPhotoStrip('Hello', [{ id: 'a', caption: 'View [1]' }, { id: 'b' }])).toBe(
      'Hello\n\n![View  1 ](media:a)\n![](media:b)',
    )
    expect(appendPhotoStrip(undefined, [{ id: 'a' }])).toBe('![](media:a)')
    expect(appendPhotoStrip('x', [])).toBe('x')
  })
})
