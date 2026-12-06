import { getDb } from '../db/connection.ts';

export interface AuditEntryInput {
  actorUserId?: number | null;
  actorIdentifier: string;
  actorRole: 'player' | 'administrator' | 'system';
  action: string;
  affectedTable: string;
  affectedRecordId?: string | number;
  reason?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

export function recordAuditLog(input: AuditEntryInput): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO audit_logs (
      actor_user_id, actor_identifier, actor_role, action,
      affected_table, affected_record_id, reason, metadata_json, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.actorUserId ?? null,
    input.actorIdentifier,
    input.actorRole,
    input.action,
    input.affectedTable,
    input.affectedRecordId !== undefined ? String(input.affectedRecordId) : '',
    input.reason || '',
    JSON.stringify(input.metadata || {}),
    input.ipAddress || ''
  );
}
