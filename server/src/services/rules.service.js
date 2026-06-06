import { isMongoReady } from '../db/mongoose.js';
import { ContactRule } from '../models/ContactRule.js';

const memoryRules = new Map();

export const rulesService = {
  async list() {
    if (isMongoReady()) {
      return ContactRule.find().sort({ updatedAt: -1 }).lean();
    }
    return Array.from(memoryRules.values());
  },

  async get(contactId) {
    if (!contactId) return null;

    if (isMongoReady()) {
      return ContactRule.findOne({ contactId }).lean();
    }

    return memoryRules.get(contactId) || null;
  },

  async upsert(contactId, patch) {
    const clean = {
      contactId,
      displayName: patch.displayName,
      enabled: patch.enabled,
      mode: patch.mode,
      notes: patch.notes,
      cooldownMs: patch.cooldownMs
    };

    Object.keys(clean).forEach((key) => clean[key] === undefined && delete clean[key]);

    if (isMongoReady()) {
      return ContactRule.findOneAndUpdate(
        { contactId },
        { $set: clean },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      ).lean();
    }

    const existing = memoryRules.get(contactId) || { contactId, enabled: true, mode: 'normal' };
    const next = { ...existing, ...clean, updatedAt: new Date().toISOString() };
    memoryRules.set(contactId, next);
    return next;
  },

  async shouldReply({ contactId, displayName }) {
    const rule = await this.get(contactId);

    if (!rule) {
      await this.upsert(contactId, { displayName, enabled: true, mode: 'normal' });
      return { ok: true, rule: { enabled: true, mode: 'normal' } };
    }

    if (rule.enabled === false || rule.mode === 'silent') {
      return { ok: false, reason: 'contact_rule_disabled', rule };
    }

    return { ok: true, rule };
  }
};
