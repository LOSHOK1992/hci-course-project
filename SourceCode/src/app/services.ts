import { Soundscape } from '../adapters/soundscape'
import { PoseCounter } from '../adapters/pose'
import { ManualContext, ManualCounter, systemClock } from '../adapters/defaults'
import { shantuan } from '../adapters/shantuan'
import { localSnapshot } from '../adapters/storage'
import type { Services } from '../ports'

export function createServices(): Services {
  return {
    clock: systemClock,
    store: localSnapshot(),
    avatar: shantuan,
    context: new ManualContext(() => null),
    counter: () => new ManualCounter(),
    poseCounter: (video, side, round) => new PoseCounter(video, side, round),
    sound: () => new Soundscape(),
    newId: () =>
      Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
        n.toString(16).padStart(8, '0'),
      ).join(''),
  }
}
