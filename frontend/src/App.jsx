import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import Login from './pages/Login'
import Register from './pages/Register'
import { PageLoader } from './components/ui'

// Pages load on demand so the first download stays small (charts etc. only load where used).
const RecruiterDashboard = lazy(() => import('./pages/RecruiterDashboard'))
const CandidateDashboard = lazy(() => import('./pages/CandidateDashboard'))
const JobManagement = lazy(() => import('./pages/JobManagement'))
const BrowseJobs = lazy(() => import('./pages/BrowseJobs'))
const JobForm = lazy(() => import('./pages/JobForm'))
const ResumeUpload = lazy(() => import('./pages/ResumeUpload'))
const ResumeAnalysis = lazy(() => import('./pages/ResumeAnalysis'))
const Rankings = lazy(() => import('./pages/Rankings'))
const CandidateProfile = lazy(() => import('./pages/CandidateProfile'))
const CandidatesList = lazy(() => import('./pages/CandidatesList'))
const CandidateComparison = lazy(() => import('./pages/CandidateComparison'))
const Applications = lazy(() => import('./pages/Applications'))
const Interviews = lazy(() => import('./pages/Interviews'))
const Analytics = lazy(() => import('./pages/Analytics'))
const UserProfile = lazy(() => import('./pages/UserProfile'))

function RoleSwitch({ recruiter, candidate }) {
  const { isRecruiter } = useAuth()
  return isRecruiter ? recruiter : candidate
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <PageLoader />
  return user ? <Navigate to="/" replace /> : children
}

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly><AuthLayout /></GuestOnly>}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<RoleSwitch recruiter={<RecruiterDashboard />} candidate={<CandidateDashboard />} />} />
          <Route path="jobs" element={<RoleSwitch recruiter={<JobManagement />} candidate={<BrowseJobs />} />} />
          <Route path="analysis/:resumeId/:jobId" element={<ResumeAnalysis />} />
          <Route path="applications" element={<Applications />} />
          <Route path="interviews" element={<Interviews />} />
          <Route path="profile" element={<UserProfile />} />

          <Route element={<ProtectedRoute role="candidate" />}>
            <Route path="my/resume" element={<CandidateProfile self />} />
          </Route>

          <Route element={<ProtectedRoute role="recruiter" />}>
            <Route path="jobs/new" element={<JobForm />} />
            <Route path="jobs/:id/edit" element={<JobForm />} />
            <Route path="jobs/:id/rankings" element={<Rankings />} />
            <Route path="resumes/upload" element={<ResumeUpload />} />
            <Route path="candidates" element={<CandidatesList />} />
            <Route path="candidates/:id" element={<CandidateProfile />} />
            <Route path="compare" element={<CandidateComparison />} />
            <Route path="analytics" element={<Analytics />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
