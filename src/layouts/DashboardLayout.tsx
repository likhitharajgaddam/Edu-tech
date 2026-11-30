import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckSquare,
  Code2,
  Compass,
  Cpu,
  FileCode2,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Terminal,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { CodePathLogo } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';

interface DashboardLayoutProps {
  title: string;
  breadcrumb?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  matchExact?: boolean;
}

const NAV_GROUPS: Array<{ heading: string; items: NavItem[] }> = [
  {
    heading: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/tracks', label: 'My Learning', icon: Compass, matchExact: true },
    ],
  },
  {
    heading: 'Learning Tracks',
    items: [
      { to: '/tracks/python', label: 'Python', icon: FileCode2 },
      { to: '/tracks/c', label: 'C Programming', icon: Cpu },
      { to: '/tracks/cpp', label: 'C++', icon: Code2 },
      { to: '/tracks/dsa', label: 'DSA', icon: Layers },
    ],
  },
  {
    heading: 'Practice & IDE',
    items: [
      { to: '/coding-practice', label: 'Coding Practice', icon: Terminal },
      { to: '/compiler', label: 'Online Compiler', icon: Code2 },
      { to: '/mcq-practice', label: 'MCQ Practice', icon: BookOpen },
    ],
  },
  {
    heading: 'Assessments',
    items: [
      { to: '/practice-tests', label: 'Practice Tests', icon: CheckSquare },
      { to: '/grand-tests', label: 'Grand Tests', icon: Trophy },
      { to: '/final-exam', label: 'Final Examination', icon: Award },
    ],
  },
  {
    heading: 'Insights & Account',
    items: [
      { to: '/exam-history', label: 'Examination History', icon: History },
      { to: '/analytics', label: 'Performance Analytics', icon: BarChart3 },
      { to: '/profile', label: 'Profile', icon: UserIcon, matchExact: true },
      { to: '/profile?tab=settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ title, breadcrumb, action, children }) => {
  const { user, isDark, toggleTheme, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isRouteActive = (item: NavItem) => {
    if (item.to === '/profile?tab=settings') {
      return location.pathname === '/profile' && location.search.includes('tab=settings');
    }
    if (item.to === '/profile') {
      return location.pathname === '/profile' && !location.search.includes('tab=settings');
    }
    if (item.matchExact) {
      return location.pathname === item.to;
    }
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#070B14] text-[#0F172A] dark:text-[#F8FAFC]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen shrink-0 flex flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] transition-[width,transform] duration-200 ease-out ${
          collapsed ? 'lg:w-[74px] w-64' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Sidebar Top Brand & Collapse Toggle */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90">
          <Link to="/dashboard" className="min-w-0 flex items-center">
            <CodePathLogo collapsed={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              {!collapsed ? (
                <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                  {group.heading}
                </p>
              ) : (
                <div className="mx-2 mb-2 border-t border-slate-100 dark:border-slate-800/80" />
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 whitespace-nowrap border ${
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/80'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      } ${collapsed ? 'lg:justify-center' : ''}`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Account & Logout Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800/90 space-y-2">
          {!collapsed && (
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B14] border border-slate-200/80 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? 'Logout' : undefined}
            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap ${
              collapsed ? 'lg:justify-center' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={collapsed ? 'lg:hidden' : ''}>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#070B14]/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">{breadcrumb}</p>
              )}
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {action}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle color theme"
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto cp-page-enter">
          {children}
        </main>
      </div>
    </div>
  );
};
