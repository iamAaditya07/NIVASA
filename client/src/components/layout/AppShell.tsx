import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bot,
  Building2,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanFace,
  Search,
  Users,
  Utensils,
  Wrench,
  X,
} from 'lucide-react';
import { Badge, NivasaLogo } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { ROLE_LABELS, relativeTime } from '../../lib/format';
import type { NotificationItem, UserRole } from '../../types';

const Ambient3D = lazy(() => import('../ui/Ambient3D'));

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    to: '/app',
    icon: LayoutDashboard,
    roles: ['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SECURITY_GUARD', 'MAINTENANCE_STAFF', 'SUPER_ADMIN'],
  },
  {
    label: 'Fees & Payments',
    to: '/app/fees',
    icon: CreditCard,
    roles: ['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SUPER_ADMIN'],
  },
  {
    label: 'Mess Menu',
    to: '/app/mess',
    icon: Utensils,
    roles: ['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SUPER_ADMIN'],
  },
  {
    label: 'Complaints',
    to: '/app/complaints',
    icon: Wrench,
    roles: ['STUDENT', 'WARDEN', 'MAINTENANCE_STAFF', 'SUPER_ADMIN'],
  },
  {
    label: 'Outpass',
    to: '/app/outpass',
    icon: ClipboardList,
    roles: ['STUDENT', 'WARDEN', 'SUPER_ADMIN'],
  },
  {
    label: 'Face Entry',
    to: '/app/face-entry',
    icon: ScanFace,
    roles: ['STUDENT', 'SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'],
  },
  {
    label: 'Attendance',
    to: '/app/attendance',
    icon: CalendarCheck,
    roles: ['STUDENT', 'SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'],
  },
  {
    label: 'Notices',
    to: '/app/notices',
    icon: FileText,
    roles: ['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SECURITY_GUARD', 'MAINTENANCE_STAFF', 'SUPER_ADMIN'],
  },
  {
    label: 'Lost & Found',
    to: '/app/lost-found',
    icon: Search,
    roles: ['STUDENT', 'WARDEN', 'SECURITY_GUARD', 'SUPER_ADMIN'],
  },
  {
    label: 'AI Assistant',
    to: '/app/assistant',
    icon: Bot,
    roles: ['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SECURITY_GUARD', 'MAINTENANCE_STAFF', 'SUPER_ADMIN'],
  },
  {
    label: 'Rooms & Students',
    to: '/app/rooms',
    icon: Building2,
    roles: ['WARDEN', 'SUPER_ADMIN'],
  },
  {
    label: 'Users & Roles',
    to: '/app/users',
    icon: Users,
    roles: ['SUPER_ADMIN'],
  },
  {
    label: 'Audit Logs',
    to: '/app/audit-logs',
    icon: History,
    roles: ['SUPER_ADMIN', 'WARDEN'],
  },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const progressRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        const doc = document.documentElement;
        const total = Math.max(1, doc.scrollHeight - doc.clientHeight);
        const ratio = Math.min(1, Math.max(0, window.scrollY / total));
        if (progressRef.current) {
          progressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
        }
        rafId = 0;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, [location.pathname]);

  const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  const fetchNotifications = async () => {
    try {
      const data = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/community/notifications'
      );
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Quietly fail background poll
    }
  };

  useEffect(() => {
    void fetchNotifications();
  }, []);

  const markRead = async (item: NotificationItem) => {
    if (!item.isRead) {
      await apiRequest(`/api/community/notifications/${item.id}/read`, { method: 'POST' }).catch(() => {});
      void fetchNotifications();
    }
    setNotifOpen(false);
    navigate(item.linkPath || '/app');
  };

  const markAllRead = async () => {
    await apiRequest('/api/community/notifications/read-all', { method: 'POST' }).catch(() => {});
    void fetchNotifications();
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-[#e1d7c8] bg-[#fffdf9] text-[#564a3e]">
      <div className="flex h-16 items-center justify-between border-b border-[#efe9df] px-5">
        <NavLink to="/app" onClick={() => setSidebarOpen(false)}>
          <NivasaLogo />
        </NavLink>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-[#938574] transition-colors duration-200 hover:bg-[#ebe1d2] hover:text-[#234b5a] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8f6b43]">
          {user?.hostelName ?? 'Aravali Residence'}
        </p>
        <nav className="space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isActive
                      ? 'bg-[#234b5a] text-[#fcfaf6] shadow-sm shadow-[#234b5a]/25'
                      : 'text-[#564a3e] hover:translate-x-1 hover:bg-[#ebe1d2]/65 hover:text-[#234b5a]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#efe9df] p-3">
        <div className="flex items-center gap-3 rounded-xl border border-[#e1d7c8] bg-[#f5efe6]/80 px-3 py-2.5 transition-all duration-300 hover:border-[#234b5a]/35">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#234b5a] to-[#1a3945] text-xs font-bold text-[#e7a855] shadow-sm">
            {user?.avatarInitials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#1f1b16]">{user?.fullName}</p>
            <p className="truncate text-[11px] text-[#706253]">
              {user ? ROLE_LABELS[user.role] : ''} · {user?.rollNumber}
            </p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-[#938574] transition-all duration-200 hover:bg-[#fffdf9] hover:text-[#234b5a] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-screen bg-[#f5efe6] text-[#1f1b16]">
      {/* Subtle top scroll progress rail */}
      <div className="no-print fixed inset-x-0 top-0 z-50 h-[2px] pointer-events-none">
        <div
          ref={progressRef}
          className="h-full origin-left bg-gradient-to-r from-[#234b5a] via-[#c98a35] to-[#e7a855]"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Subtle lazy-loaded 3D ambient atmosphere behind warm beige canvas */}
      <div className="no-print nivasa-draft-grid pointer-events-none fixed inset-0 z-0 opacity-75">
        <Suspense fallback={null}>
          <Ambient3D variant="app" className="h-full w-full" />
        </Suspense>
      </div>

      {/* Desktop sidebar */}
      <aside className="no-print relative z-20 hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="animate-fade-in fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#1f1b16]/35 backdrop-blur-[3px]" onClick={() => setSidebarOpen(false)} />
          <aside className="animate-drawer-in relative z-10 w-64 max-w-[82vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#e1d7c8] bg-[#fffdf9]/85 px-4 backdrop-blur-lg sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-[#564a3e] transition-all duration-200 hover:bg-[#ebe1d2] hover:text-[#234b5a] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <Badge tone="indigo">{user ? ROLE_LABELS[user.role] : ''}</Badge>
              {user?.roomNumber && <Badge tone="slate">Room {user.roomNumber}</Badge>}
              <span className="text-xs text-[#938574]">{user?.blockLabel ?? 'Block A'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  void fetchNotifications();
                }}
                className="relative rounded-xl border border-[#ded0bb] bg-[#fffdf9] p-2 text-[#564a3e] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#234b5a]/45 hover:bg-[#ebe1d2]/60 hover:text-[#234b5a] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="animate-pulse-soft absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e7a855] px-1 text-[10px] font-bold text-[#1f1b16] shadow-sm">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="animate-scale-in absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[#ded0bb] bg-[#fffdf9] shadow-2xl shadow-[#1f1b16]/12">
                    <div className="flex items-center justify-between border-b border-[#efe9df] px-4 py-3">
                      <span className="text-xs font-semibold text-[#1f1b16]">Notifications</span>
                      {unreadCount > 0 && (
                        <button onClick={markAllRead} className="text-[11px] font-medium text-[#234b5a] hover:underline cursor-pointer">
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#efe9df]">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-[#938574]">You’re all caught up.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <button
                            key={n.id}
                            onClick={() => markRead(n)}
                            className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors duration-200 hover:bg-[#f5efe6] cursor-pointer ${
                              n.isRead ? 'opacity-65' : 'bg-[#ebe1d2]/45'
                            }`}
                          >
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                n.isRead ? 'bg-[#cbc0ae]' : 'bg-[#e7a855]'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#1f1b16]">{n.title}</p>
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-[#706253]">{n.message}</p>
                              <p className="mt-1 text-[10px] text-[#938574]">{relativeTime(n.createdAt)}</p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={handleLogout}
              className="hidden items-center gap-1.5 rounded-xl border border-[#ded0bb] bg-[#fffdf9] px-3 py-2 text-xs font-medium text-[#564a3e] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#234b5a]/45 hover:bg-[#ebe1d2]/60 hover:text-[#234b5a] sm:inline-flex cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </header>

        <main key={location.pathname} className="animate-depth-up mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
