import mongoose from 'mongoose';

const messageLogSchema = new mongoose.Schema({
  messageId: { type: String, index: true },
  chatId: { type: String, index: true },
  contactName: String,
  direction: { type: String, enum: ['incoming', 'outgoing', 'system'], required: true },
  body: String,
  aiReply: String,
  mediaType: String,
  status: { type: String, default: 'logged' },
  reason: String,
  metadata: mongoose.Schema.Types.Mixed
}, { timestamps: true });

export const MessageLog = mongoose.models.MessageLog || mongoose.model('MessageLog', messageLogSchema);
