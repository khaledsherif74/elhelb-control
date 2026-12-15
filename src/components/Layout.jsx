import { Outlet } from 'react-router'
import TopNav from './TopNav'
import AskHost from './AskHost'
import useLiveUpdates from '../features/live/useLiveUpdates'

export default function Layout() {
  useLiveUpdates()
  return (
    <div className="app">
      <TopNav />
      <main className="page">
        <Outlet />
      </main>
      <AskHost />
    </div>
  )
}
