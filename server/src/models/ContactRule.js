import mongoose from 'mongoose';

const contactRuleSchema = new mongoose.Schema({
  contactId: { type: String, unique: true, index: true },
  displayName: String,
  enabled: { type: Boolean, default: true },
  mode: {
    type: String,
    enum: ['normal', 'study', 'reminder', 'silent'],
    default: 'normal'
  },
  notes: String,
  cooldownMs: Number
}, { timestamps: true });

export const ContactRule = mongoose.models.ContactRule || mongoose.model('ContactRule', contactRuleSchema);
