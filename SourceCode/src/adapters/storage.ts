import { snapshotSchema } from '../domain/model'
import type { SnapshotStore } from '../ports'

export const SNAPSHOT_KEY = 'campus-health.snapshot'
export function localSnapshot(storage: () => Storage = () => window.localStorage): SnapshotStore {
  return {
    load() {
      const raw = storage().getItem(SNAPSHOT_KEY)
      if (raw === null) return null
      const snapshot = snapshotSchema.parse(JSON.parse(raw))
      // Previous builds preselected library without an explicit choice.
      if (!snapshot.preferences.quietConfigured) {
        snapshot.preferences.quietPlaces = []
        snapshot.preferences.quietConfigured = true
      }
      return snapshot
    },
    save(value) {
      storage().setItem(SNAPSHOT_KEY, JSON.stringify(snapshotSchema.parse(value)))
    },
    clear() {
      storage().removeItem(SNAPSHOT_KEY)
    },
  }
}
