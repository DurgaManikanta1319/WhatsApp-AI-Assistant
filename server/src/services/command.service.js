import { stateService } from './state.service.js';
import { reminderService } from './reminder.service.js';

function parseDuration(value = '') {
  const match = value.match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  return amount * { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit];
}

export const commandService = {
  async handle({ body, chat, chatId }) {
    if (!body?.startsWith('!')) return null;

    const [command, ...rest] = body.trim().split(/\s+/);
    const text = rest.join(' ');
    stateService.increment('commands');

    if (command === '!help') {
      return 'Commands: !status, !study on/off, !remind 10m text';
    }

    if (command === '!status') {
      const status = stateService.getPublicState();
      return `Bot ${status.botEnabled ? 'on' : 'off'}, WhatsApp ${status.whatsapp.status}, AI ${status.aiStatus}.`;
    }

    if (command === '!study') {
      return text === 'on'
        ? 'Study mode noted for this chat. I will keep answers focused.'
        : 'Study mode command received. Use dashboard contact rules for persistence.';
    }

    if (command === '!remind') {
      const [duration, ...messageParts] = rest;
      const delay = parseDuration(duration);
      const reminderText = messageParts.join(' ');

      if (!delay || !reminderText) {
        return 'Use: !remind 10m your reminder text';
      }

      reminderService.create({
        chatId,
        text: reminderText,
        dueAt: new Date(Date.now() + delay).toISOString()
      });
      return `Done. I will remind you in ${duration}.`;
    }

    return null;
  }
};
