import type { FeatureCollection, MultiLineString, Point } from 'geojson'
import type { Entry } from '../model/types'

export interface TrackFeatureProps {
  entryId: string
}

export interface PhotoFeatureProps {
  entryId: string
  mediaId: string
}

/** Photos with a position (GPS or time-matched). Others are text-only. */
export function photosToGeoJson(entries: Entry[]): FeatureCollection<Point, PhotoFeatureProps> {
  return {
    type: 'FeatureCollection',
    features: entries.flatMap((entry) =>
      entry.media.flatMap((m) =>
        m.position
          ? [
              {
                type: 'Feature' as const,
                properties: { entryId: entry.id, mediaId: m.id },
                geometry: { type: 'Point' as const, coordinates: [m.position.lon, m.position.lat] },
              },
            ]
          : [],
      ),
    ),
  }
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
