import { HashRouter, NavLink, Route, Routes, Navigate, Link } from 'react-router-dom'
import {
  BookOpen,
  Footprints,
  Moon,
  LayoutGrid,
  Settings,
  HeartPulse,
  ShieldCheck,
} from 'lucide-react'
import { AppProvider } from './state'
import { createServices } from './services'
import { AvatarSlot } from '../ui/common'
import { Today, Records, SettingsPage } from '../features/today'
import { Study, StudySession } from '../features/study'
import { Move, ActivityPage } from '../features/move'
import { Rest, WindDown, Sleep } from '../features/rest'
import styles from './Shell.module.css'
import '../ui/base.css'

const defaults = createServices()
const entries = [
  ['/today', '今天', LayoutGrid],
  ['/study', '学习', BookOpen],
  ['/move', '运动', Footprints],
  ['/rest', '休息', Moon],
  ['/settings', '设置', Settings],
] as const
export default function App({ services = defaults }) {
  return (
    <AppProvider services={services}>
      <HashRouter>
        <div className={styles.shell}>
          <aside className={styles.sidebar}>
            <Link className={styles.logo} to="/today">
              <span>
                <HeartPulse size={26} />
              </span>
              校园健康管家
            </Link>
            <nav aria-label="主导航">
              {entries.map(([to, label, Icon]) => (
                <NavLink key={to} to={to}>
                  <Icon size={21} />
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className={styles.local}>
              <ShieldCheck size={17} /> 数据仅保存在本机
            </div>
          </aside>
          <main className={styles.content}>
            <Link className={styles.mobileSettings} to="/settings" aria-label="设置">
              <Settings size={21} />
            </Link>
            <AvatarSlot />
            <Routes>
              <Route path="/today" element={<Today />} />
              <Route path="/records/:id" element={<Records />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/study" element={<Study />} />
              <Route path="/study/:id" element={<StudySession />} />
              <Route path="/move" element={<Move />} />
              <Route path="/move/:id" element={<ActivityPage key="move" mode="move" />} />
              <Route path="/break/:id" element={<ActivityPage key="break" mode="break" />} />
              <Route path="/nap/:id" element={<ActivityPage key="nap" mode="nap" />} />
              <Route path="/rest" element={<Rest />} />
              <Route path="/wind-down" element={<WindDown />} />
              <Route path="/sleep" element={<Sleep />} />
              <Route path="*" element={<Navigate to="/today" replace />} />
            </Routes>
          </main>
        </div>
      </HashRouter>
    </AppProvider>
  )
}
