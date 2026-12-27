import React, { useCallback, useEffect, useState } from 'react';
import { Dumbbell, Users, LogIn, LogOut, User as UserIcon } from 'lucide-react';
import { api, getToken, setToken } from './api';
import type { User, UserSummary } from './types';
import AuthModal from './AuthModal';
import UsersHome from './UsersHome';
import StatsDashboard from './StatsDashboard';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [viewedUser, setViewedUser] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      setUsers(await api.listUsers());
    } catch (err: any) {
      setUsersError(err?.message || 'Failed to load registered users');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (getToken()) {
        try {
          const { user } = await api.me();
          if (active) setCurrentUser(user);
        } catch {
          setToken(null);
        }
      }
      if (active) setCheckingAuth(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!checkingAuth) loadUsers();
  }, [checkingAuth, loadUsers]);

  const handleAuthenticated = (user: User) => {
    setCurrentUser(user);
    setAuthModalOpen(false);
    loadUsers();
  };

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    setToken(null);
    setCurrentUser(null);
    if (
      viewedUser &&
      currentUser &&
      viewedUser.toLowerCase() === currentUser.username.toLowerCase()
    ) {
      setViewedUser(null);
    }
    loadUsers();
  };

  const readOnly =
    !viewedUser ||
    !currentUser ||
    currentUser.username.toLowerCase() !== viewedUser.toLowerCase();

  const goHome = () => setViewedUser(null);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200 pb-20">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 cursor-pointer" onClick={goHome}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Dumbbell className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                IRON QUEST
              </h1>
              <p className="text-[11px] uppercase tracking-widest text-emerald-400 font-semibold hidden sm:block">
                12% BF Aesthetic Blueprint
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={goHome}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                !viewedUser
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Users</span>
            </button>
            {currentUser && (
              <button
                onClick={() => setViewedUser(currentUser.username)}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewedUser &&
                  viewedUser.toLowerCase() === currentUser.username.toLowerCase()
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">My Stats</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {currentUser ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200">
                  <UserIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">{currentUser.username}</span>
                </span>
                <button
                  onClick={handleLogout}
                  title="Log out"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-xs font-bold cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Log Out</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Log In / Sign Up</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {viewedUser ? (
        <StatsDashboard
          key={`${viewedUser}-${readOnly ? 'readonly' : 'editable'}`}
          readOnly={readOnly}
          username={viewedUser}
          onBack={goHome}
          onLogin={() => setAuthModalOpen(true)}
        />
      ) : (
        <UsersHome
          users={users}
          currentUser={currentUser}
          loading={usersLoading || checkingAuth}
          error={usersError}
          onRetry={loadUsers}
          onViewStats={(username) => setViewedUser(username)}
          onLogin={() => setAuthModalOpen(true)}
        />
      )}

      {authModalOpen && (
        <AuthModal
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </div>
  );
}
