import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isMongoReady } from '../db/mongoose.js';
import { MessageLog } from '../models/MessageLog.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

const recentMessages = [];
const memoryByChat = new Map();
const repeatedCache = new Map();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.resolve(__dirname, '../../../logs/messages.ndjson');

function trimText(value = '', max = 2000) {
  return String(value).slice(0, max);
}

function messageHash(chatId, body) {
  return crypto.createHash('sha256').update(`${chatId}:${body.trim().toLowerCase()}`).digest('hex');
}

export const chatService = {
  async log(event) {
    const payload = {
      ...event,
      body: trimText(event.body),
      aiReply: trimText(event.aiReply),
      createdAt: new Date().toISOString()
    };

    recentMessages.unshift(payload);
    recentMessages.splice(150);

    if (payload.chatId && (payload.body || payload.aiReply)) {
      const memory = memoryByChat.get(payload.chatId) || [];
      if (payload.body) memory.push({ role: 'user', text: payload.body });
      if (payload.aiReply) memory.push({ role: 'assistant', text: payload.aiReply });
      memoryByChat.set(payload.chatId, memory.slice(-env.MAX_MEMORY_MESSAGES));
    }

    try {
      await fs.mkdir(path.dirname(logPath), { recursive: true });
      await fs.appendFile(logPath, `${JSON.stringify(payload)}\n`, 'utf8');
    } catch (error) {
      logger.warn('Could not write message log file', { error: error.message });
    }

    if (isMongoReady()) {
      try {
        await MessageLog.create(payload);
      } catch (error) {
        logger.warn('Could not write message to MongoDB', { error: error.message });
      }
    }

    return payload;
  },

  getRecentMessages(limit = 50) {
    return recentMessages.slice(0, Number(limit));
  },

  getMemory(chatId) {
    return memoryByChat.get(chatId) || [];
  },

  isRepeated(chatId, body) {
    if (!body?.trim()) return false;

    const hash = messageHash(chatId, body);
    const now = Date.now();
    const lastSeen = repeatedCache.get(hash);
    repeatedCache.set(hash, now);

    for (const [key, timestamp] of repeatedCache.entries()) {
      if (now - timestamp > env.REPEATED_MESSAGE_WINDOW_MS) {
        repeatedCache.delete(key);
      }
    }

    return Boolean(lastSeen && now - lastSeen < env.REPEATED_MESSAGE_WINDOW_MS);
  }
};
