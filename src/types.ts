export type AppView =
  | 'home'
  | 'tournaments'
  | 'tournament'
  | 'fixtures'
  | 'results'
  | 'leaderboard'
  | 'players'
  | 'player'
  | 'hall-of-fame'
  | 'rules'
  | 'login'
  | 'register'
  | 'recover'
  | 'dashboard'
  | 'notifications'
  | 'admin-login'
  | 'admin-dashboard';

export interface AppRoute {
  view: AppView;
  id?: number;
}

export interface NotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  link_view: string;
  link_id: number | null;
  is_read: number;
  created_at: string;
}

export interface ToastNotice {
  id: string;
  title: string;
  message: string;
  tone?: 'info' | 'success' | 'gold' | 'error';
}
