import crypto from 'node:crypto';
import { logger } from '../config/logger.js';

const reminders = new Map();
let sendReminder = null;

function schedule(reminder) {
  const delay = Math.max(0, new Date(reminder.dueAt).getTime() - Date.now());
  reminder.timer = setTimeout(async () => {
    try {
      reminder.status = 'sent';
      reminder.sentAt = new Date().toISOString();
      if (sendReminder) {
        await sendReminder(reminder);
      }
    } catch (error) {
      reminder.status = 'error';
      reminder.error = error.message;
      logger.error('Reminder send failed', { error: error.message, reminderId: reminder.id });
    }
  }, delay);
}

export const reminderService = {
  setSender(sender) {
    sendReminder = sender;
  },

  create({ chatId, contactName = '', text, dueAt }) {
    const reminder = {
      id: crypto.randomUUID(),
      chatId,
      contactName,
      text,
      dueAt: new Date(dueAt).toISOString(),
      status: 'scheduled',
      createdAt: new Date().toISOString()
    };

    reminders.set(reminder.id, reminder);
    schedule(reminder);
    return this.toPublic(reminder);
  },

  list() {
    return Array.from(reminders.values())
      .map((reminder) => this.toPublic(reminder))
      .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  },

  cancel(id) {
    const reminder = reminders.get(id);
    if (!reminder) return null;
    if (reminder.timer) clearTimeout(reminder.timer);
    reminder.status = 'cancelled';
    reminder.cancelledAt = new Date().toISOString();
    reminders.delete(id);
    return this.toPublic(reminder);
  },

  toPublic(reminder) {
    const { timer, ...publicReminder } = reminder;
    return publicReminder;
  }
};
