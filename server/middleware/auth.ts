import type { NextFunction, Request, Response } from 'express';
import { CONFIG } from '../config.ts';
import { getDb } from '../db/connection.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { hashToken } from '../utils/crypto.ts';

export interface AuthenticatedContext {
  userId: number;
  role: 'player' | 'administrator';
  status: 'active' | 'suspended' | 'banned';
  playerId?: number;
  gamingUsername?: string;
  adminId?: number;
  adminIdentifier?: string;
  sessionId: number;
}

export interface AuthedRequest extends Request {
  auth?: AuthenticatedContext;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = getDb();
  const tokenHash = hashToken(token);
  const sessionRow = db
    .prepare(`
      SELECT s.id AS session_id, s.user_id, s.role, s.expires_at, u.status
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as
    | {
        session_id: number;
        user_id: number;
        role: 'player' | 'administrator';
        expires_at: string;
        status: 'active' | 'suspended' | 'banned';
      }
    | undefined;

  if (!sessionRow) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  if (new Date(sessionRow.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionRow.session_id);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  if (sessionRow.status === 'banned') {
    res.status(403).json({ error: 'Account has been banned for rule violations.' });
    return;
  }

  if (sessionRow.status === 'suspended') {
    res.status(403).json({ error: 'Account is currently suspended. Contact tournament administration.' });
    return;
  }

  const ctx: AuthenticatedContext = {
    userId: sessionRow.user_id,
    role: sessionRow.role,
    status: sessionRow.status,
    sessionId: sessionRow.session_id,
  };

  if (sessionRow.role === 'player') {
    const player = db
      .prepare('SELECT id, gaming_username FROM player_profiles WHERE user_id = ?')
      .get(sessionRow.user_id) as { id: number; gaming_username: string } | undefined;
    if (!player) {
      res.status(401).json({ error: 'Player profile not found.' });
      return;
    }
    ctx.playerId = player.id;
    ctx.gamingUsername = player.gaming_username;
  } else {
    const admin = db
      .prepare('SELECT id, admin_identifier FROM administrator_accounts WHERE user_id = ?')
      .get(sessionRow.user_id) as { id: number; admin_identifier: string } | undefined;
    if (!admin) {
      res.status(403).json({ error: 'Administrator account not verified.' });
      return;
    }
    ctx.adminId = admin.id;
    ctx.adminIdentifier = admin.admin_identifier;
  }

  req.auth = ctx;
  next();
}

export function requirePlayer(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.auth || req.auth.role !== 'player' || !req.auth.playerId) {
      res.status(403).json({ error: 'Player account required.' });
      return;
    }
    next();
  });
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (
      !req.auth ||
      req.auth.role !== 'administrator' ||
      req.auth.adminIdentifier !== CONFIG.ADMIN_IDENTIFIER
    ) {
      recordAuditLog({
        actorUserId: req.auth?.userId ?? null,
        actorIdentifier: req.auth?.gamingUsername || req.auth?.adminIdentifier || 'unknown',
        actorRole: req.auth?.role || 'player',
        action: 'UNAUTHORIZED_ADMIN_ROUTE_ATTEMPT',
        affectedTable: 'admin_routes',
        affectedRecordId: req.originalUrl,
        reason: 'Non-administrator or non-authorized identifier attempted to access restricted administrator endpoint.',
        ipAddress: req.ip || '',
      });
      res.status(403).json({ error: 'Forbidden: Administrator privileges strictly restricted to account 254112167030.' });
      return;
    }
    next();
  });
}
