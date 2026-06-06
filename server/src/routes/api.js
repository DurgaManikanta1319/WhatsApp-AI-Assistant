import { Router } from 'express';
import { stateService } from '../services/state.service.js';
import { chatService } from '../services/chat.service.js';
import { rulesService } from '../services/rules.service.js';
import { aiService } from '../services/ai.service.js';
import { approvalService } from '../services/approval.service.js';
import { reminderService } from '../services/reminder.service.js';
import { isMongoReady } from '../db/mongoose.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, mongo: isMongoReady(), time: new Date().toISOString() });
});

apiRouter.get('/status', (_req, res) => {
  res.json(stateService.getPublicState());
});

apiRouter.get('/messages', (req, res) => {
  res.json({ messages: chatService.getRecentMessages(req.query.limit || 50) });
});

apiRouter.get('/rules', async (_req, res, next) => {
  try {
    res.json({ rules: await rulesService.list() });
  } catch (error) {
    next(error);
  }
});

apiRouter.post('/rules/:contactId', async (req, res, next) => {
  try {
    const rule = await rulesService.upsert(req.params.contactId, req.body);
    res.json({ rule });
  } catch (error) {
    next(error);
  }
});

apiRouter.get('/settings', (_req, res) => {
  res.json(stateService.getPublicState());
});

apiRouter.post('/settings', (req, res) => {
  const state = stateService.updateSettings(req.body);
  req.app.locals.io.emit('status:update', state);
  res.json(state);
});

apiRouter.post('/bot/toggle', (req, res) => {
  const current = stateService.getPublicState();
  const state = stateService.update({ botEnabled: req.body.enabled ?? !current.botEnabled });
  req.app.locals.io.emit('status:update', state);
  res.json(state);
});

apiRouter.post('/test-ai', async (req, res, next) => {
  try {
    const reply = await aiService.generateReply({
      contactName: 'Dashboard test',
      message: req.body.message || 'Say hello in one short WhatsApp-style sentence.',
      history: [],
      persona: stateService.getPublicState().personaPreset
    });
    res.json({ reply: reply || 'AI could not generate a reply. Check OpenAI API key, quota, or billing.' });
  } catch (error) {
    next(error);
  }
});

apiRouter.get('/approvals', (_req, res) => {
  res.json({ approvals: approvalService.list() });
});

apiRouter.post('/approvals/:id/approve', async (req, res, next) => {
  try {
    const approval = await req.app.locals.whatsapp.approveReply(req.params.id);
    res.json({ approval, approvals: approvalService.list() });
  } catch (error) {
    next(error);
  }
});

apiRouter.post('/approvals/:id/reject', async (req, res, next) => {
  try {
    const approval = await req.app.locals.whatsapp.rejectReply(req.params.id);
    res.json({ approval, approvals: approvalService.list() });
  } catch (error) {
    next(error);
  }
});

apiRouter.get('/reminders', (_req, res) => {
  res.json({ reminders: reminderService.list() });
});

apiRouter.post('/reminders', (req, res) => {
  const { chatId, contactName, text, dueAt, delayMinutes } = req.body;
  if (!chatId || !text) {
    return res.status(400).json({ error: 'chatId and text are required' });
  }

  const reminderDueAt = dueAt || new Date(Date.now() + Number(delayMinutes || 10) * 60_000).toISOString();
  const reminder = reminderService.create({ chatId, contactName, text, dueAt: reminderDueAt });
  req.app.locals.io.emit('reminders:update', reminderService.list());
  res.json({ reminder, reminders: reminderService.list() });
});

apiRouter.delete('/reminders/:id', (req, res) => {
  const reminder = reminderService.cancel(req.params.id);
  if (!reminder) {
    return res.status(404).json({ error: 'Reminder not found' });
  }
  req.app.locals.io.emit('reminders:update', reminderService.list());
  res.json({ reminder, reminders: reminderService.list() });
});

apiRouter.post('/send', async (req, res, next) => {
  try {
    const { chatId, text } = req.body;
    if (!chatId || !text) {
      return res.status(400).json({ error: 'chatId and text are required' });
    }

    const result = await req.app.locals.whatsapp.sendMessage(chatId, text);
    res.json({ ok: true, id: result.id?._serialized });
  } catch (error) {
    next(error);
  }
});
