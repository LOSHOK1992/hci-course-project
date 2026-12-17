import { ManualContext, ManualCounter, noAvatar, systemClock } from '../adapters/defaults'
import { localSnapshot } from '../adapters/storage'
import type { Services } from '../ports'

export function createServices(): Services {
  return {
    clock: systemClock,
    store: localSnapshot(),
    avatar: noAvatar,
    context: new ManualContext(() => null),
    counter: () => new ManualCounter(),
    newId: () =>
      Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
        n.toString(16).padStart(8, '0'),
      ).join(''),
  }
}
