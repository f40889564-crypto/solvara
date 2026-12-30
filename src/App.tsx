import { Link, Route, Routes } from 'react-router-dom'
import { Layout, RequireAuth } from './components/Layout'
import { useI18n } from './lib/i18n'
import Landing from './pages/Landing'
import { Login, Signup } from './pages/Auth'
import Radar from './pages/Radar'
import ProblemNew from './pages/ProblemNew'
import ProblemDetail from './pages/ProblemDetail'
import Connect from './pages/Connect'
import Projects from './pages/Projects'
import ProjectNew from './pages/ProjectNew'
import ProjectDetail from './pages/ProjectDetail'
import Launch from './pages/Launch'
import LaunchDetail from './pages/LaunchDetail'
import MyProfile from './pages/MyProfile'
import Organizations from './pages/Organizations'
import OrganizationDetail from './pages/OrganizationDetail'
import PublicProfile from './pages/PublicProfile'
import Notifications from './pages/Notifications'
import Admin from './pages/Admin'
import AdminAccess from './pages/AdminAccess'
import { ForgotPassword, ResetPassword } from './pages/Password'
import Dashboard from './pages/Dashboard'
import Chat from './pages/Chat'
import Payments from './pages/Payments'

function NotFound() {
  const { t } = useI18n()
  return (
    <div className="container narrow center-text section">
      <h1>404</h1>
      <p className="muted">{t('common.notFound')}</p>
      <Link to="/" className="btn btn-primary">
        {t('common.home')}
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="radar" element={<Radar />} />
        <Route path="radar/:id" element={<ProblemDetail />} />
        <Route path="connect" element={<Connect />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:id" element={<ProjectDetail />} />
        <Route path="launch" element={<Launch />} />
        <Route path="launch/:id" element={<LaunchDetail />} />
        <Route path="organizations" element={<Organizations />} />
        <Route path="organizations/:id" element={<OrganizationDetail />} />
        <Route path="u/:username" element={<PublicProfile />} />
        <Route element={<RequireAuth />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="chat" element={<Chat />} />
          <Route path="payments" element={<Payments />} />
          <Route path="radar-new" element={<ProblemNew />} />
          <Route path="projects-new" element={<ProjectNew />} />
          <Route path="profile" element={<MyProfile />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="admin-access" element={<AdminAccess />} />
        </Route>
        <Route element={<RequireAuth staff />}>
          <Route path="admin" element={<Admin />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
