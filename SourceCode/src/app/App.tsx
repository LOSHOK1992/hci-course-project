import { useEffect, lazy, Suspense } from 'react'
import { HashRouter, useLocation, Route, Routes, Navigate, Link } from 'react-router-dom'
import { BookOpen, Footprints, Moon, LayoutGrid, Settings, ShieldCheck } from 'lucide-react'
import { SoundProvider, MiniPlayer } from '../features/rest/SoundPlayer'
import { SessionNotice } from '../ui/Session'
import { AppProvider, useApp } from './state'
import { createServices } from './services'
import { Today, Records, SettingsPage } from '../features/today'
import { UndoNotice } from '../features/today/Overview'
import { Study, StudySession } from '../features/study'
import { Move, ActivityPage } from '../features/move'
import { Breathing } from '../features/rest/Breathing'
import { Rhythm } from '../features/rest/Rhythm'
import { Trends } from '../features/today/Trends'
import { Rest, WindDown, Sleep } from '../features/rest'
import logo from '../ui/mark.svg'
import styles from './Shell.module.css'
import '../ui/base.css'

const Relax = lazy(() => import('../features/rest/Relax'))
const Habits = lazy(() => import('../features/today/Habits'))
const Weekly = lazy(() => import('../features/today/Weekly'))
const Usage = lazy(() => import('../features/study/Usage').then((m) => ({ default: m.Usage })))
const Stretch = lazy(() =>
  import('../features/study/Stretch').then((m) => ({ default: m.Stretch })),
)
const Review = lazy(() => import('../features/move/Review'))
const RoutesPage = lazy(() => import('../features/move/RoutesPage'))
const Reach = lazy(() => import('../features/move/Reach'))
const defaults = createServices()
const entries = [
  ['/today', '今天', LayoutGrid],
  ['/study', '学习', BookOpen],
  ['/move', '运动', Footprints],
  ['/rest', '休息', Moon],
  ['/settings', '设置', Settings],
] as const
function StudyVisibility() {
  const { send } = useApp()
  const { pathname } = useLocation()
  const studyPage = pathname === '/study' || /^\/study\/s-[^/]+$/.test(pathname)
  useEffect(() => {
    if (!studyPage) return
    const update = () => send({ type: 'studyView', visible: !document.hidden })
    const leave = () => send({ type: 'studyView', visible: false })
    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', update)
      leave()
    }
  }, [studyPage, send])
  return null
}
function Navigation() {
  const { pathname } = useLocation()
  const section = pathname.split('/')[1]
  const active = ['nap', 'wind-down', 'sleep'].includes(section ?? '') ? '/rest' : '/' + section
  return (
    <nav aria-label="主导航">
      {entries.map(([to, label, Icon]) => (
        <Link key={to} to={to} aria-current={active === to ? 'page' : undefined}>
          <Icon size={21} />
          {label}
        </Link>
      ))}
    </nav>
  )
}

export default function App({ services = defaults }) {
  return (
    <AppProvider services={services}>
      <HashRouter>
        <SoundProvider>
          <StudyVisibility />
          <div className={styles.shell}>
            <aside className={styles.sidebar}>
              <Link className={styles.logo} to="/today">
                <img src={logo} width="36" height="38" alt="" />
                校园健康管家
              </Link>
              <Navigation />
              <div className={styles.local}>
                <ShieldCheck size={17} /> 数据仅保存在本机
              </div>
            </aside>
            <main className={styles.content}>
              <Link className={styles.mobileSettings} to="/settings" aria-label="设置">
                <Settings size={21} />
              </Link>
              <MiniPlayer />
              <SessionNotice />
              <Routes>
                <Route path="/today" element={<Today />} />
                <Route path="/today/trends" element={<Trends />} />
                <Route
                  path="/today/habits"
                  element={
                    <Suspense fallback={<p role="status">正在打开习惯…</p>}>
                      <Habits />
                    </Suspense>
                  }
                />
                <Route
                  path="/today/weekly"
                  element={
                    <Suspense fallback={<p role="status">正在打开回顾…</p>}>
                      <Weekly />
                    </Suspense>
                  }
                />
                <Route path="/rest/rhythm" element={<Rhythm />} />
                <Route path="/rest/breathe" element={<Breathing />} />
                <Route path="/records/:id" element={<Records />} />
                <Route path="/move/records/:id" element={<Records />} />
                <Route path="/rest/records/:id" element={<Records />} />
                <Route path="/study/records/:id" element={<Records />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/study" element={<Study />} />
                <Route
                  path="/study/usage"
                  element={
                    <Suspense fallback={<p role="status">正在打开回顾…</p>}>
                      <Usage />
                    </Suspense>
                  }
                />
                <Route
                  path="/study/stretch"
                  element={
                    <Suspense fallback={<p role="status">正在打开示范…</p>}>
                      <Stretch />
                    </Suspense>
                  }
                />
                <Route path="/study/:id" element={<StudySession />} />
                <Route path="/move" element={<Move />} />
                <Route
                  path="/move/reach"
                  element={
                    <Suspense fallback={<p role="status">正在打开抬手触达…</p>}>
                      <Reach />
                    </Suspense>
                  }
                />
                <Route
                  path="/move/review"
                  element={
                    <Suspense fallback={<p role="status">正在打开回顾…</p>}>
                      <Review />
                    </Suspense>
                  }
                />
                <Route
                  path="/move/routes"
                  element={
                    <Suspense fallback={<p role="status">正在打开校园路线…</p>}>
                      <RoutesPage />
                    </Suspense>
                  }
                />
                <Route path="/move/:id" element={<ActivityPage key="move" mode="move" />} />
                <Route path="/break/:id" element={<ActivityPage key="break" mode="break" />} />
                <Route path="/nap/:id" element={<ActivityPage key="nap" mode="nap" />} />
                <Route path="/rest" element={<Rest />} />
                <Route
                  path="/rest/relax"
                  element={
                    <Suspense fallback={<p role="status">准备放松…</p>}>
                      <Relax />
                    </Suspense>
                  }
                />
                <Route path="/wind-down" element={<WindDown />} />
                <Route path="/sleep" element={<Sleep />} />
                <Route path="*" element={<Navigate to="/today" replace />} />
              </Routes>
              <UndoNotice />
            </main>
          </div>
        </SoundProvider>
      </HashRouter>
    </AppProvider>
  )
}
