import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pkg from 'whatsapp-web.js';
import qrcodeTerminal from 'qrcode-terminal';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { stateService } from './state.service.js';
import { chatService } from './chat.service.js';
import { aiService } from './ai.service.js';
import { rulesService } from './rules.service.js';
import { commandService } from './command.service.js';
import { approvalService } from './approval.service.js';
import { reminderService } from './reminder.service.js';

const { Client, LocalAuth } = pkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sessionPath = path.resolve(__dirname, '../../../sessions');
const cooldownByChat = new Map();

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function getContactName(message) {
  try {
    const contact = await message.getContact();
    return contact.pushname || contact.name || contact.number || message.from;
  } catch {
    return message.from;
  }
}

export function createWhatsAppService(io) {
  const client = new Client({
    authStrategy: new LocalAuth({
      clientId: 'personal-assistant',
      dataPath: sessionPath
    }),
    puppeteer: {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
  });

  function emitStatus() {
    io.emit('status:update', stateService.getPublicState());
  }

  async function logAndEmit(event) {
    const logged = await chatService.log(event);
    io.emit('message:new', logged);
    emitStatus();
    return logged;
  }

  async function handleMessage(message) {
    if (message.fromMe) return;

    const chat = await message.getChat();
    const chatId = message.from;
    const contactName = await getContactName(message);
    const body = message.body || '';
    const mediaType = message.hasMedia ? message.type : null;
    const historyBeforeMessage = chatService.getMemory(chatId);
    let media = null;

    stateService.increment('incoming');
    await logAndEmit({
      messageId: message.id?._serialized,
      chatId,
      contactName,
      direction: 'incoming',
      body,
      mediaType,
      status: 'received'
    });

    if (chatId === 'status@broadcast') {
      stateService.increment('ignored');
      await logAndEmit({
        chatId,
        contactName,
        direction: 'system',
        body,
        mediaType,
        status: 'ignored',
        reason: 'status_broadcast_ignored'
      });
      return;
    }

    const commandReply = await commandService.handle({ body, chat, chatId });
    if (commandReply) {
      await chat.sendStateTyping();
      await wait(900);
      await chat.sendMessage(commandReply);
      stateService.increment('outgoing');
      await logAndEmit({ chatId, contactName, direction: 'outgoing', aiReply: commandReply, status: 'command_reply' });
      return;
    }

    const status = stateService.getPublicState();
    if (!status.botEnabled) {
      stateService.increment('ignored');
      await logAndEmit({ chatId, contactName, direction: 'system', body, status: 'ignored', reason: 'bot_disabled' });
      return;
    }

    if (chat.isGroup && status.ignoreGroups) {
      stateService.increment('ignored');
      await logAndEmit({ chatId, contactName, direction: 'system', body, status: 'ignored', reason: 'group_ignored' });
      return;
    }

    if (message.hasMedia && mediaType === 'image' && stateService.getPublicState().imageUnderstandingEnabled) {
      try {
        media = await message.downloadMedia();
      } catch (error) {
        logger.warn('Could not download image media', { error: error.message });
      }
    }

    if (!body.trim() && !media) {
      stateService.increment('ignored');
      await logAndEmit({
        chatId,
        contactName,
        direction: 'system',
        status: 'ignored',
        reason: mediaType ? `future_media_support_${mediaType}` : 'empty_message',
        mediaType
      });
      return;
    }

    if (chatService.isRepeated(chatId, body)) {
      stateService.increment('ignored');
      await logAndEmit({ chatId, contactName, direction: 'system', body, status: 'ignored', reason: 'repeated_message' });
      return;
    }

    const ruleResult = await rulesService.shouldReply({ contactId: chatId, displayName: contactName });
    if (!ruleResult.ok) {
      stateService.increment('ignored');
      await logAndEmit({ chatId, contactName, direction: 'system', body, status: 'ignored', reason: ruleResult.reason });
      return;
    }

    const cooldownMs = ruleResult.rule?.cooldownMs || status.cooldownMs;
    const lastReplyAt = cooldownByChat.get(chatId) || 0;
    if (Date.now() - lastReplyAt < cooldownMs) {
      stateService.increment('ignored');
      await logAndEmit({ chatId, contactName, direction: 'system', body, status: 'ignored', reason: 'cooldown_active' });
      return;
    }

    const reply = aiService.getLocalReply(body) || await aiService.generateReply({
      contactName,
      message: body || (media ? 'The contact sent an image.' : ''),
      history: historyBeforeMessage,
      mode: ruleResult.rule?.mode,
      notes: ruleResult.rule?.notes,
      persona: status.personaPreset,
      media
    });

    if (!reply) {
      stateService.increment('ignored');
      await logAndEmit({
        chatId,
        contactName,
        direction: 'system',
        body,
        status: 'ignored',
        reason: 'ai_error_no_reply_sent'
      });
      return;
    }

    if (status.replyApprovalEnabled) {
      const approval = approvalService.create({ chatId, contactName, body, reply, mediaType });
      io.emit('approval:new', approval);
      stateService.increment('ignored');
      await logAndEmit({
        chatId,
        contactName,
        direction: 'system',
        body,
        aiReply: reply,
        mediaType,
        status: 'pending_approval',
        reason: 'reply_approval_enabled'
      });
      return;
    }

    await chat.sendStateTyping();
    await wait(randomBetween(status.typingDelayMinMs, status.typingDelayMaxMs));
    await chat.sendMessage(reply);
    cooldownByChat.set(chatId, Date.now());
    stateService.increment('outgoing');

    await logAndEmit({
      chatId,
      contactName,
      direction: 'outgoing',
      aiReply: reply,
      status: 'sent'
    });
  }

  client.on('qr', async (qr) => {
    qrcodeTerminal.generate(qr, { small: true });
    const qrDataUrl = await QRCode.toDataURL(qr);
    stateService.updateWhatsapp({ status: 'qr', qr, qrDataUrl });
    emitStatus();
    logger.info('WhatsApp QR generated. Scan it from WhatsApp Linked Devices.');
  });

  client.on('ready', () => {
    stateService.updateWhatsapp({
      status: 'ready',
      qr: null,
      qrDataUrl: null,
      account: client.info?.pushname || client.info?.wid?.user || 'connected'
    });
    emitStatus();
    logger.info('WhatsApp client ready');
  });

  client.on('authenticated', () => {
    stateService.updateWhatsapp({ status: 'authenticated' });
    emitStatus();
    logger.info('WhatsApp authenticated');
  });

  client.on('auth_failure', (message) => {
    stateService.increment('errors');
    stateService.updateWhatsapp({ status: 'auth_failure', lastDisconnect: message });
    emitStatus();
    logger.error('WhatsApp authentication failure', { message });
  });

  client.on('disconnected', (reason) => {
    stateService.updateWhatsapp({ status: 'disconnected', lastDisconnect: reason });
    emitStatus();
    logger.warn('WhatsApp disconnected', { reason });
    setTimeout(() => client.initialize().catch((error) => logger.error('Reconnect failed', { error: error.message })), 5000);
  });

  client.on('message', (message) => {
    handleMessage(message).catch(async (error) => {
      logger.error('Message handler failed', { error: error.message, stack: error.stack });
      stateService.increment('errors');
      emitStatus();
    });
  });

  reminderService.setSender(async (reminder) => {
    await client.sendMessage(reminder.chatId, `Reminder: ${reminder.text}`);
    stateService.increment('outgoing');
    await logAndEmit({
      chatId: reminder.chatId,
      contactName: reminder.contactName,
      direction: 'outgoing',
      aiReply: `Reminder: ${reminder.text}`,
      status: 'reminder_sent'
    });
    io.emit('reminders:update', reminderService.list());
  });

  return {
    initialize() {
      stateService.updateWhatsapp({ status: 'initializing' });
      emitStatus();
      client.initialize();
    },

    async destroy() {
      await client.destroy();
    },

    async sendMessage(chatId, text) {
      if (!env.ALLOW_OUTBOUND_API_SEND) {
        const error = new Error('Outbound API send is disabled. Set ALLOW_OUTBOUND_API_SEND=true for personal trusted use.');
        error.status = 403;
        throw error;
      }

      const result = await client.sendMessage(chatId, text);
      stateService.increment('outgoing');
      await logAndEmit({ chatId, direction: 'outgoing', aiReply: text, status: 'api_sent' });
      return result;
    },

    async approveReply(approvalId) {
      const approval = approvalService.get(approvalId);
      if (!approval) {
        const error = new Error('Approval not found');
        error.status = 404;
        throw error;
      }

      await client.sendMessage(approval.chatId, approval.reply);
      approvalService.resolve(approvalId, 'sent');
      stateService.increment('outgoing');
      await logAndEmit({
        chatId: approval.chatId,
        contactName: approval.contactName,
        direction: 'outgoing',
        aiReply: approval.reply,
        status: 'approved_sent'
      });
      io.emit('approval:update', approvalService.list());
      return approval;
    },

    async rejectReply(approvalId) {
      const approval = approvalService.resolve(approvalId, 'rejected');
      if (!approval) {
        const error = new Error('Approval not found');
        error.status = 404;
        throw error;
      }
      await logAndEmit({
        chatId: approval.chatId,
        contactName: approval.contactName,
        direction: 'system',
        body: approval.body,
        aiReply: approval.reply,
        status: 'approval_rejected'
      });
      io.emit('approval:update', approvalService.list());
      return approval;
    }
  };
}
