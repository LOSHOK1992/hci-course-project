import type { CampusRoute } from '../model'

export type RouteFilter = {
  start: string
  end: string
  via: string
  roundTrip: boolean
  available: number
}

// Only measured routes belong in the shared catalogue. The endpoint is the turn point.
export const verifiedRoutes: (CampusRoute & { checkedOn: string })[] = []
export const examples: CampusRoute[] = import.meta.env.DEV
  ? [
      { stops: ['教学楼', '三迎桥', '紫霞湖畔'], minutes: 5, checkedOn: null },
      { stops: ['教学楼', '三迎桥'], minutes: 3, checkedOn: null },
      { stops: ['教学楼', '图书馆', '紫霞湖畔'], minutes: 8, checkedOn: null },
      { stops: ['图书馆', '三迎桥', '紫霞湖畔'], minutes: 6, checkedOn: null },
    ]
  : []

export function fromLandmark(routes: CampusRoute[], start: string) {
  return routes.flatMap((r) =>
    r.stops[0] === start
      ? [r]
      : r.stops.at(-1) === start
        ? [{ ...r, stops: [...r.stops].reverse() }]
        : [],
  )
}
export function planWalk(routes: CampusRoute[], filter: RouteFilter) {
  const { start, end, via, available, roundTrip } = filter
  const options = fromLandmark(routes, start)
    .filter((r) => r.minutes * (roundTrip ? 2 : 1) <= available)
    .sort((a, b) => a.minutes - b.minutes)
  const match = options.find(
    (r) => r.stops.at(-1) === end && (!via || r.stops.slice(1, -1).includes(via)),
  )
  return { match, alternative: match ? undefined : options[0] }
}

export function routeLabel(route: CampusRoute) {
  return route.stops.join(' → ')
}
