import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { LoadingScreen } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AuditLogsPage, RoomsPage, UsersPage } from './pages/AdminPages';
import AttendancePage from './pages/AttendancePage';
import AssistantPage from './pages/AssistantPage';
import ComplaintsPage from './pages/ComplaintsPage';
import DashboardPage from './pages/DashboardPage';
import FeesPage from './pages/FeesPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import LostFoundPage from './pages/LostFoundPage';
import MessPage from './pages/MessPage';
import NoticesPage from './pages/NoticesPage';
import OutpassPage from './pages/OutpassPage';
import FaceEntryPage from './pages/FaceEntryPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5efe6]">
        <LoadingScreen />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route path="/app" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/app/fees" element={<ProtectedRoute><FeesPage /></ProtectedRoute>} />
            <Route path="/app/mess" element={<ProtectedRoute><MessPage /></ProtectedRoute>} />
            <Route path="/app/complaints" element={<ProtectedRoute><ComplaintsPage /></ProtectedRoute>} />
            <Route path="/app/outpass" element={<ProtectedRoute><OutpassPage /></ProtectedRoute>} />
            <Route path="/app/face-entry" element={<ProtectedRoute><FaceEntryPage /></ProtectedRoute>} />
            <Route path="/app/attendance" element={<ProtectedRoute><AttendancePage /></ProtectedRoute>} />
            <Route path="/app/qr-pass" element={<Navigate to="/app/face-entry" replace />} />
            <Route path="/app/notices" element={<ProtectedRoute><NoticesPage /></ProtectedRoute>} />
            <Route path="/app/lost-found" element={<ProtectedRoute><LostFoundPage /></ProtectedRoute>} />
            <Route path="/app/assistant" element={<ProtectedRoute><AssistantPage /></ProtectedRoute>} />
            <Route path="/app/rooms" element={<ProtectedRoute><RoomsPage /></ProtectedRoute>} />
            <Route path="/app/users" element={<ProtectedRoute><UsersPage /></ProtectedRoute>} />
            <Route path="/app/audit-logs" element={<ProtectedRoute><AuditLogsPage /></ProtectedRoute>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
