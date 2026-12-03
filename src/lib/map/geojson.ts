import type { FeatureCollection, MultiLineString } from 'geojson'
import type { Entry } from '../model/types'

export interface TrackFeatureProps {
  entryId: string
}

export function tracksToGeoJson(
  entries: Entry[],
): FeatureCollection<MultiLineString, TrackFeatureProps> {
  return {
    type: 'FeatureCollection',
    features: entries.map((entry) => ({
      type: 'Feature',
      id: entry.id,
      properties: { entryId: entry.id },
      geometry: {
        type: 'MultiLineString',
        coordinates: entry.track.segments.map((seg) => seg.map((p) => [p.lon, p.lat])),
      },
    })),
  }
}
