import { snapshotSchema } from '../domain/model'
import type { SnapshotStore } from '../ports'

export const SNAPSHOT_KEY = 'campus-health.snapshot'
export function localSnapshot(storage: () => Storage = () => window.localStorage): SnapshotStore {
  return {
    load() {
      const raw = storage().getItem(SNAPSHOT_KEY)
      if (raw === null) return null
      return snapshotSchema.parse(JSON.parse(raw))
    },
    save(value) {
      storage().setItem(SNAPSHOT_KEY, JSON.stringify(snapshotSchema.parse(value)))
    },
    clear() {
      storage().removeItem(SNAPSHOT_KEY)
    },
  }
}
