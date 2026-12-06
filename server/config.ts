import crypto from 'node:crypto';
import path from 'node:path';

const ephemeralSessionSecret = crypto.randomBytes(32).toString('hex');

export const CONFIG = {
  PORT: Number(process.env.PORT || 3000),
  DATA_DIR: path.resolve(process.cwd(), 'data'),
  DB_PATH: process.env.NEXTGEN_DB_PATH
    ? path.resolve(process.env.NEXTGEN_DB_PATH)
    : path.resolve(process.cwd(), 'data', 'nextgen.db'),
  UPLOADS_DIR: path.resolve(process.cwd(), 'data', 'uploads'),
  WHATSAPP_BOT_DIR: path.resolve(process.cwd(), 'data', 'whatsapp-bot-auth'),
  SESSION_SECRET: process.env.SESSION_SECRET || ephemeralSessionSecret,
  SESSION_TTL_MS: 1000 * 60 * 60 * 24, // 24 hours
  ADMIN_SESSION_TTL_MS: 1000 * 60 * 60 * 4, // 4 hours auto-expiration
  ADMIN_IDENTIFIER: '254112167030',
  ADMIN_ENV_PASSWORD: process.env.ADMIN_PASSWORD || '',
  WHATSAPP_API_TOKEN: process.env.WHATSAPP_API_TOKEN || '',
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
};
