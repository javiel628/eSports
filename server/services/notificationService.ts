import { getDb } from '../db/connection.ts';
import { getWhatsappBotStatus, sendWhatsappBotText } from './whatsappBotService.ts';

export type NotificationCategory =
  | 'account'
  | 'tournament'
  | 'fixture'
  | 'match_reminder'
  | 'result_submitted'
  | 'result_approved'
  | 'result_rejected'
  | 'dispute_update'
  | 'leaderboard'
  | 'achievement'
  | 'announcement'
  | 'admin_notice';

const WHATSAPP_FORWARD_CATEGORIES = new Set<NotificationCategory>([
  'tournament',
  'fixture',
  'match_reminder',
  'result_approved',
  'result_rejected',
  'dispute_update',
  'achievement',
  'admin_notice',
  'announcement',
]);

export interface CreateNotificationInput {
  userId: number;
  category: NotificationCategory;
  title: string;
  message: string;
  linkView?: string;
  linkId?: number | null;
  dedupeKey?: string | null;
}

export function createNotification(input: CreateNotificationInput): void {
  const db = getDb();
  if (input.category === 'announcement') {
    const pref = db
      .prepare('SELECT mute_announcements FROM notification_preferences WHERE user_id = ?')
      .get(input.userId) as { mute_announcements: number } | undefined;
    if (pref && pref.mute_announcements === 1) {
      return;
    }
  }

  const dedupeKey = input.dedupeKey || `${input.category}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  const info = db.prepare(`
    INSERT OR IGNORE INTO notifications (
      user_id, category, title, message, link_view, link_id, dedupe_key
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.userId,
    input.category,
    input.title,
    input.message,
    input.linkView || '',
    input.linkId ?? null,
    dedupeKey
  );

  if (info.changes > 0 && WHATSAPP_FORWARD_CATEGORIES.has(input.category) && getWhatsappBotStatus().status === 'connected') {
    const player = db
      .prepare('SELECT whatsapp_number FROM player_profiles WHERE user_id = ?')
      .get(input.userId) as { whatsapp_number: string } | undefined;
    if (player?.whatsapp_number) {
      void sendWhatsappBotText(
        player.whatsapp_number,
        `NEXTGEN ESPORTS · ${input.title}\n\n${input.message}`
      );
    }
  }
}

export function notifyAllActivePlayers(
  category: NotificationCategory,
  title: string,
  message: string,
  linkView = '',
  linkId: number | null = null,
  dedupePrefix = ''
): void {
  const db = getDb();
  const players = db
    .prepare(`SELECT id FROM users WHERE role = 'player' AND status = 'active'`)
    .all() as { id: number }[];
  for (const p of players) {
    createNotification({
      userId: p.id,
      category,
      title,
      message,
      linkView,
      linkId,
      dedupeKey: dedupePrefix ? `${dedupePrefix}:u${p.id}` : null,
    });
  }
}
