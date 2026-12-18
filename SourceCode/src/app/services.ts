import { Soundscape } from '../adapters/soundscape'
import { BrowserPhoneMotion } from '../adapters/motion'
import { fetchCampusWeather } from '../adapters/weather'
import { ExercisePoseCounter, PoseCamera, PoseCounter, StretchPoseCounter } from '../adapters/pose'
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
    weather: fetchCampusWeather,
    phoneMotion: () => new BrowserPhoneMotion(),
    counter: () => new ManualCounter(),
    exerciseCounter: (video, exercise) => new ExercisePoseCounter(video, exercise),
    stretchCounter: (video) => new StretchPoseCounter(video),
    postureCamera: (video) => new PoseCamera(video, 250),
    poseCounter: (video, side, round) => new PoseCounter(video, side, round),
    sound: () => new Soundscape(),
    newId: () =>
      Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
        n.toString(16).padStart(8, '0'),
      ).join(''),
  }
}
