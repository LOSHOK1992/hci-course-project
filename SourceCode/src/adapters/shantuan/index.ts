import type { AvatarPort, AvatarView } from '../../ports'
import artwork from './shantuan.svg?raw'
import styles from './Shantuan.module.css'

function pose({ activity }: Readonly<AvatarView>) {
  switch (activity) {
    case 'study':
      return 'reading'
    case 'move':
      return 'moving'
    case 'sleepPrep':
    case 'nap':
    case 'break':
      return 'sleeping'
    default:
      return 'greeting'
  }
}

// Import only the bundled illustration. User data never becomes SVG markup.
export const shantuan: AvatarPort = {
  mount(target, initial) {
    const drawing = new DOMParser().parseFromString(artwork, 'image/svg+xml').documentElement
    const svg = document.importNode(drawing, true)
    svg.classList.add(styles.buddy!)
    function update(view: Readonly<AvatarView>) {
      svg.setAttribute('data-pose', pose(view))
      svg.setAttribute('data-reminder', view.reminder)
      svg.setAttribute('data-reduced', String(view.reducedMotion))
    }
    update(initial)
    target.replaceChildren(svg)
    return { update, dispose: () => svg.remove() }
  },
}
