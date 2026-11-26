import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, Briefcase, CalendarClock, ClipboardList, FileText, LayoutDashboard, LogOut, Menu, ScanSearch,
  Upload, UserCircle, Users, X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { PageLoader } from '../components/ui'

const RECRUITER_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/jobs', label: 'Job Openings', icon: Briefcase },
  { to: '/resumes/upload', label: 'Upload Resumes', icon: Upload },
  { to: '/candidates', label: 'Candidates', icon: Users },
  { to: '/applications', label: 'Applications', icon: ClipboardList },
  { to: '/interviews', label: 'Interviews', icon: CalendarClock },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
]

const CANDIDATE_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/jobs', label: 'Browse Jobs', icon: Briefcase },
  { to: '/my/resume', label: 'My Resume & Profile', icon: FileText },
  { to: '/applications', label: 'My Applications', icon: ClipboardList },
  { to: '/interviews', label: 'My Interviews', icon: CalendarClock },
]

export default function AppLayout() {
  const { user, isRecruiter, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const nav = isRecruiter ? RECRUITER_NAV : CANDIDATE_NAV

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-300">
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-white/10">
        <div className="rounded-lg bg-brand-600 p-1.5"><ScanSearch className="h-5 w-5 text-white" /></div>
        <div>
          <p className="text-sm font-semibold text-white leading-tight">TalentLens</p>
          <p className="text-[11px] text-slate-400 leading-tight">AI Resume Screening</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive ? 'bg-brand-600 text-white' : 'hover:bg-white/5 hover:text-white'}`}>
            <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3 space-y-1">
        <NavLink to="/profile" onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white'}`}>
          <UserCircle className="h-[18px] w-[18px]" />
          <span className="truncate">{user?.full_name}</span>
        </NavLink>
        <button onClick={() => { logout(); navigate('/login') }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5 hover:text-white">
          <LogOut className="h-[18px] w-[18px]" /> Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0">{sidebar}</aside>
      {open && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">{sidebar}</aside>
        </div>
      )}
      <div className="flex-1 lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 backdrop-blur px-4 sm:px-6">
          <button className="lg:hidden btn-ghost px-2" onClick={() => setOpen(true)} aria-label="Open menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <div className="hidden lg:block text-sm text-slate-500">
            {isRecruiter ? 'Recruiter workspace' : 'Candidate portal'}
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 capitalize">{user?.role}</span>
            <div className="h-8 w-8 rounded-full bg-navy-800 text-white flex items-center justify-center text-sm font-semibold">
              {user?.full_name?.[0]?.toUpperCase()}
            </div>
          </div>
        </header>
        <main className="px-4 sm:px-6 py-6 max-w-7xl mx-auto">
          {/* keyed by path so a slow page chunk shows the loader instead of the previous page */}
          <Suspense key={location.pathname} fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
