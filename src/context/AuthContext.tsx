import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';

export interface PlayerSessionUser {
  userId: number;
  playerId: number;
  gamingUsername: string;
  whatsappUsername: string;
  country: string;
  favouriteClub: string;
  avatarUrl: string;
  isVerified: boolean;
  rulesVersionAccepted: string;
}

export interface AdminSessionUser {
  userId: number;
  adminIdentifier: string;
  displayName: string;
  twoFactorEnabled: boolean;
}

interface AuthContextValue {
  role: 'guest' | 'player' | 'administrator';
  player: PlayerSessionUser | null;
  admin: AdminSessionUser | null;
  unreadNotifications: number;
  setUnreadNotifications: (count: number) => void;
  loginPlayer: (token: string, user: PlayerSessionUser) => void;
  loginAdmin: (token: string, admin: AdminSessionUser) => void;
  refreshPlayerSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<'guest' | 'player' | 'administrator'>('guest');
  const [player, setPlayer] = useState<PlayerSessionUser | null>(null);
  const [admin, setAdmin] = useState<AdminSessionUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const loginPlayer = useCallback((token: string, user: PlayerSessionUser) => {
    setAuthToken(token);
    setRole('player');
    setPlayer(user);
    setAdmin(null);
  }, []);

  const loginAdmin = useCallback((token: string, adminUser: AdminSessionUser) => {
    setAuthToken(token);
    setRole('administrator');
    setAdmin(adminUser);
    setPlayer(null);
  }, []);

  const refreshPlayerSession = useCallback(async () => {
    try {
      const data = await apiRequest<{ role: string; user?: PlayerSessionUser; admin?: AdminSessionUser }>('/auth/session');
      if (data.role === 'player' && data.user) {
        setPlayer(data.user);
      } else if (data.role === 'administrator' && data.admin) {
        setAdmin(data.admin);
      }
    } catch {
      // ignore if session expired
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setRole('guest');
    setPlayer(null);
    setAdmin(null);
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        role,
        player,
        admin,
        unreadNotifications,
        setUnreadNotifications,
        loginPlayer,
        loginAdmin,
        refreshPlayerSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
