import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { CONFIG } from '../config.ts';

export type WhatsappBotConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'pairing_ready'
  | 'connected'
  | 'error';

export interface WhatsappDeliveryRecord {
  timestamp: string;
  target: string;
  kind: 'dm' | 'group';
  sent: boolean;
  error?: string;
}

export interface WhatsappBotState {
  status: WhatsappBotConnectionStatus;
  pairingCode: string | null;
  pairingPhone: string | null;
  connectedPhone: string | null;
  connectedName: string | null;
  lastError: string | null;
  updatedAt: string;
  recentDeliveries: WhatsappDeliveryRecord[];
}

const silentLogger = pino({ level: 'silent' });

let activeSock: WASocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pairingExpiresAt = 0;
let reconnectAttempts = 0;
let generationId = 0;
const onConnectListeners: Array<() => void | Promise<void>> = [];

export function onWhatsappBotConnected(listener: () => void | Promise<void>): void {
  onConnectListeners.push(listener);
}

let botState: WhatsappBotState = {
  status: 'disconnected',
  pairingCode: null,
  pairingPhone: null,
  connectedPhone: null,
  connectedName: null,
  lastError: null,
  updatedAt: new Date().toISOString(),
  recentDeliveries: [],
};

function recordDelivery(entry: Omit<WhatsappDeliveryRecord, 'timestamp'>) {
  const record: WhatsappDeliveryRecord = {
    ...entry,
    timestamp: new Date().toISOString(),
  };
  botState = {
    ...botState,
    recentDeliveries: [record, ...botState.recentDeliveries].slice(0, 15),
    ...(entry.sent ? {} : { lastError: entry.error || botState.lastError }),
    updatedAt: record.timestamp,
  };
}

function updateState(partial: Partial<WhatsappBotState>) {
  botState = {
    ...botState,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeWhatsappDigits(raw: string): string {
  return String(raw || '').replace(/[^\d]/g, '');
}

function formatPairingCode(raw: string): string {
  const clean = String(raw || '').trim().toUpperCase();
  if (clean.length === 8 && !clean.includes('-')) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

function extractPhoneFromJid(jid?: string | null): string | null {
  if (!jid) return null;
  const base = jid.split('@')[0]?.split(':')[0] || '';
  return base ? `+${base}` : null;
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function closeCurrentSocket() {
  clearReconnectTimer();
  generationId += 1;
  if (activeSock) {
    try {
      activeSock.ev.removeAllListeners('connection.update');
      activeSock.ev.removeAllListeners('creds.update');
      activeSock.end(undefined);
    } catch {
      // ignore socket teardown error
    }
    activeSock = null;
  }
}

function hasSavedCredentials(): boolean {
  const credsPath = path.join(CONFIG.WHATSAPP_BOT_DIR, 'creds.json');
  return fs.existsSync(credsPath);
}

async function openSocketSession(myGen: number): Promise<WASocket> {
  fs.mkdirSync(CONFIG.WHATSAPP_BOT_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(CONFIG.WHATSAPP_BOT_DIR);

  let waVersion: [number, number, number] | undefined;
  try {
    const latest = await fetchLatestBaileysVersion();
    if (Array.isArray(latest?.version) && latest.version.length === 3) {
      waVersion = latest.version;
    }
  } catch {
    // Use Baileys built-in fallback version if network check fails
  }

  const sock = makeWASocket({
    ...(waVersion ? { version: waVersion } : {}),
    auth: state,
    logger: silentLogger,
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    connectTimeoutMs: 25000,
    keepAliveIntervalMs: 30000,
  });

  activeSock = sock;
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    if (myGen !== generationId) return;

    const { connection, lastDisconnect } = update;

    if (connection === 'open') {
      reconnectAttempts = 0;
      pairingExpiresAt = 0;
      const connectedPhone = extractPhoneFromJid(sock.user?.id);
      const connectedName = sock.user?.name || null;
      updateState({
        status: 'connected',
        pairingCode: null,
        connectedPhone,
        connectedName,
        lastError: null,
      });
      console.log(`NEXTGEN WhatsApp Bot connected (${connectedPhone || 'linked device'}).`);
      for (const listener of onConnectListeners) {
        try {
          void listener();
        } catch {
          // ignore listener error
        }
      }
      return;
    }

    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as any)?.output?.statusCode as number | undefined;
      const isLoggedOut =
        statusCode === DisconnectReason.loggedOut ||
        statusCode === DisconnectReason.forbidden ||
        statusCode === DisconnectReason.multideviceMismatch;

      if (isLoggedOut) {
        pairingExpiresAt = 0;
        closeCurrentSocket();
        try {
          fs.rmSync(CONFIG.WHATSAPP_BOT_DIR, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }
        updateState({
          status: 'disconnected',
          pairingCode: null,
          pairingPhone: null,
          connectedPhone: null,
          connectedName: null,
          lastError: 'WhatsApp session was logged out from the linked device. Generate a new pairing code to reconnect.',
        });
        return;
      }

      const isRegistered = Boolean(state.creds?.registered);
      const isRestartRequired = statusCode === DisconnectReason.restartRequired;
      const isStillPairing = pairingExpiresAt > Date.now();

      if (isRegistered || isRestartRequired || isStillPairing) {
        if (reconnectAttempts >= 6) {
          updateState({
            status: 'error',
            lastError: 'WhatsApp connection lost after multiple retries. Click Generate Pairing Code or Reconnect.',
          });
          return;
        }
        reconnectAttempts += 1;
        const waitMs = isRestartRequired ? 500 : Math.min(2000 * reconnectAttempts, 10000);
        if (!isStillPairing) {
          updateState({ status: 'connecting', lastError: null });
        }
        clearReconnectTimer();
        reconnectTimer = setTimeout(() => {
          if (myGen !== generationId) return;
          void openSocketSession(myGen).catch((err: any) => {
            if (myGen !== generationId) return;
            updateState({
              status: 'error',
              lastError: err?.message || 'Failed to reconnect WhatsApp bot socket.',
            });
          });
        }, waitMs);
      } else {
        updateState({
          status: 'disconnected',
          pairingCode: null,
          lastError: (lastDisconnect?.error as any)?.message || 'WhatsApp socket closed before pairing completed.',
        });
      }
    }
  });

  return sock;
}

export function getWhatsappBotStatus(): WhatsappBotState {
  return { ...botState };
}

export async function initWhatsappBotIfLinked(): Promise<void> {
  if (!hasSavedCredentials()) return;
  try {
    closeCurrentSocket();
    const myGen = generationId;
    updateState({ status: 'connecting', lastError: null });
    await openSocketSession(myGen);
  } catch (err: any) {
    updateState({
      status: 'error',
      lastError: err?.message || 'Failed to resume saved WhatsApp bot session.',
    });
  }
}

export async function requestWhatsappBotPairing(rawPhone: string): Promise<WhatsappBotState> {
  const digits = normalizeWhatsappDigits(rawPhone);
  if (digits.length < 8 || digits.length > 15) {
    throw new Error('Enter a valid WhatsApp phone number with country code (8-15 digits, e.g. 254112167030).');
  }

  const hadActiveSock = Boolean(activeSock);
  closeCurrentSocket();
  if (hadActiveSock) {
    await new Promise((r) => setTimeout(r, 250));
  }
  try {
    fs.rmSync(CONFIG.WHATSAPP_BOT_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup error
  }

  reconnectAttempts = 0;
  pairingExpiresAt = Date.now() + 3 * 60 * 1000;
  const myGen = generationId;

  updateState({
    status: 'connecting',
    pairingCode: null,
    pairingPhone: `+${digits}`,
    connectedPhone: null,
    connectedName: null,
    lastError: null,
  });

  const sock = await openSocketSession(myGen);

  // Wait until Baileys finishes noise handshake and emits the initial QR/pairing readiness signal
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      sock.ev.off('connection.update', onReady);
      reject(new Error('Timed out waiting for WhatsApp pairing socket readiness.'));
    }, 15000);

    const onReady = (u: { qr?: string; connection?: string; lastDisconnect?: { error?: unknown } }) => {
      if (settled) return;
      if (myGen !== generationId) {
        settled = true;
        clearTimeout(timeout);
        sock.ev.off('connection.update', onReady);
        reject(new Error('Pairing request superseded.'));
        return;
      }
      if (u.qr || u.connection === 'open') {
        settled = true;
        clearTimeout(timeout);
        sock.ev.off('connection.update', onReady);
        // Short settle delay recommended by Baileys before calling requestPairingCode
        setTimeout(resolve, 600);
      } else if (u.connection === 'close') {
        settled = true;
        clearTimeout(timeout);
        sock.ev.off('connection.update', onReady);
        const msg = (u.lastDisconnect?.error as any)?.message || 'WhatsApp connection closed during setup.';
        reject(new Error(msg));
      }
    };

    sock.ev.on('connection.update', onReady);
  });

  if (myGen !== generationId) {
    throw new Error('Pairing request superseded by a newer request.');
  }

  const rawCode = await sock.requestPairingCode(digits);
  const formatted = formatPairingCode(rawCode);

  updateState({
    status: 'pairing_ready',
    pairingCode: formatted,
    pairingPhone: `+${digits}`,
    lastError: null,
  });

  return getWhatsappBotStatus();
}

export async function disconnectWhatsappBot(): Promise<WhatsappBotState> {
  pairingExpiresAt = 0;
  const sock = activeSock;
  closeCurrentSocket();

  if (sock) {
    try {
      await sock.logout();
    } catch {
      // ignore remote logout error
    }
  }

  try {
    fs.rmSync(CONFIG.WHATSAPP_BOT_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup failure
  }

  updateState({
    status: 'disconnected',
    pairingCode: null,
    pairingPhone: null,
    connectedPhone: null,
    connectedName: null,
    lastError: null,
  });

  return getWhatsappBotStatus();
}

export async function sendWhatsappBotText(
  toNumber: string,
  text: string
): Promise<{ sent: boolean; reason?: string }> {
  const digits = normalizeWhatsappDigits(toNumber);

  if (botState.status === 'connecting') {
    const deadline = Date.now() + 4000;
    while (botState.status === 'connecting' && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (botState.status !== 'connected' || !activeSock) {
    const reason =
      botState.lastError ||
      'WhatsApp bot is not currently connected. Link your bot device in Admin Dashboard → WhatsApp Bot.';
    recordDelivery({ target: digits || toNumber, kind: 'dm', sent: false, error: reason });
    return { sent: false, reason };
  }

  if (digits.length < 8 || digits.length > 15) {
    const reason = 'Invalid recipient WhatsApp number.';
    recordDelivery({ target: toNumber, kind: 'dm', sent: false, error: reason });
    return { sent: false, reason };
  }

  try {
    let targetJid = `${digits}@s.whatsapp.net`;
    try {
      const lookup = await activeSock.onWhatsApp(digits);
      if (Array.isArray(lookup) && lookup[0]?.exists && lookup[0]?.jid) {
        targetJid = lookup[0].jid;
      }
    } catch {
      // Proceed with standard JID if onWhatsApp lookup fails
    }

    await activeSock.sendMessage(targetJid, { text });
    recordDelivery({ target: `+${digits}`, kind: 'dm', sent: true });
    return { sent: true };
  } catch (err: any) {
    const reason = err?.message || 'Failed to send WhatsApp message.';
    recordDelivery({ target: `+${digits}`, kind: 'dm', sent: false, error: reason });
    return { sent: false, reason };
  }
}

export function extractWhatsappInviteCode(rawUrlOrCode: string): string | null {
  const input = String(rawUrlOrCode || '').trim();
  if (!input) return null;
  const urlMatch = /chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{15,30})/i.exec(input);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[A-Za-z0-9]{15,30}$/.test(input)) return input;
  return null;
}

export interface WhatsappGroupSummary {
  jid: string;
  subject: string;
  participantCount: number;
}

export async function listJoinedWhatsappGroups(): Promise<WhatsappGroupSummary[]> {
  if (botState.status !== 'connected' || !activeSock) {
    return [];
  }
  const map = await activeSock.groupFetchAllParticipating();
  return Object.values(map)
    .map((g) => ({
      jid: g.id,
      subject: g.subject || g.id,
      participantCount: Array.isArray(g.participants) ? g.participants.length : 0,
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

export async function resolveAndJoinGroupFromInvite(
  inviteUrlOrCode: string
): Promise<{ jid: string; subject: string }> {
  if (botState.status !== 'connected' || !activeSock) {
    throw new Error('Connect the WhatsApp Bot first before linking a WhatsApp group.');
  }
  const code = extractWhatsappInviteCode(inviteUrlOrCode);
  if (!code) {
    throw new Error('Invalid WhatsApp group invite link.');
  }

  const info = await activeSock.groupGetInviteInfo(code);
  const groupJid = info?.id;
  const subject = info?.subject || groupJid || 'WhatsApp Group';
  if (!groupJid) {
    throw new Error('Could not resolve WhatsApp group from that invite link.');
  }

  // Join the group if not already participating
  try {
    const joined = await activeSock.groupFetchAllParticipating();
    if (!joined[groupJid]) {
      await activeSock.groupAcceptInvite(code);
    }
  } catch {
    try {
      await activeSock.groupAcceptInvite(code);
    } catch {
      // Ignore if already a member or invite requires admin approval
    }
  }

  return { jid: groupJid, subject };
}

export async function sendWhatsappGroupUpdate(params: {
  groupJid: string;
  text: string;
  imagePath?: string | null;
  mentionPhones?: string[];
}): Promise<{ sent: boolean; reason?: string }> {
  if (botState.status !== 'connected' || !activeSock) {
    return { sent: false, reason: 'WhatsApp bot is not currently connected.' };
  }
  const jid = String(params.groupJid || '').trim();
  if (!jid.endsWith('@g.us')) {
    return { sent: false, reason: 'Valid target WhatsApp group JID is required.' };
  }

  const mentionJids: string[] = [];
  for (const rawPhone of params.mentionPhones || []) {
    const digits = normalizeWhatsappDigits(rawPhone);
    if (digits.length >= 8 && digits.length <= 15) {
      const mJid = `${digits}@s.whatsapp.net`;
      if (!mentionJids.includes(mJid)) mentionJids.push(mJid);
    }
  }

  try {
    await activeSock.sendMessage(jid, {
      ...(params.imagePath && fs.existsSync(params.imagePath)
        ? { image: fs.readFileSync(params.imagePath), caption: params.text }
        : { text: params.text }),
      ...(mentionJids.length > 0 ? { mentions: mentionJids } : {}),
    });
    recordDelivery({ target: jid, kind: 'group', sent: true });
    return { sent: true };
  } catch (err: any) {
    const reason = err?.message || 'Failed to send WhatsApp group message.';
    recordDelivery({ target: jid, kind: 'group', sent: false, error: reason });
    return { sent: false, reason };
  }
}
