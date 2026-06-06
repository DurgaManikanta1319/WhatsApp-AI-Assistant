import { Server } from 'socket.io';
import { env } from './config/env.js';
import { stateService } from './services/state.service.js';
import { chatService } from './services/chat.service.js';
import { approvalService } from './services/approval.service.js';
import { reminderService } from './services/reminder.service.js';

export function createSocketServer(server) {
  const io = new Server(server, {
    cors: {
      origin: env.CLIENT_ORIGIN,
      credentials: true
    }
  });

  io.on('connection', (socket) => {
    socket.emit('status:update', stateService.getPublicState());
    socket.emit('messages:recent', chatService.getRecentMessages(50));
    socket.emit('approval:update', approvalService.list());
    socket.emit('reminders:update', reminderService.list());
  });

  return io;
}
