import { env } from '../config/env.js';

const state = {
  botEnabled: env.BOT_ENABLED,
  ignoreGroups: env.IGNORE_GROUPS,
  cooldownMs: env.COOLDOWN_MS,
  repeatedMessageWindowMs: env.REPEATED_MESSAGE_WINDOW_MS,
  typingDelayMinMs: env.TYPING_DELAY_MIN_MS,
  typingDelayMaxMs: env.TYPING_DELAY_MAX_MS,
  replyApprovalEnabled: env.REPLY_APPROVAL_ENABLED,
  imageUnderstandingEnabled: env.IMAGE_UNDERSTANDING_ENABLED,
  personaPreset: env.PERSONA_PRESET,
  aiStatus: env.AI_PROVIDER === 'ollama' || env.OPENAI_API_KEY || env.GEMINI_API_KEY ? 'ready' : 'missing_api_key',
  whatsapp: {
    status: 'initializing',
    qr: null,
    qrDataUrl: null,
    account: null,
    lastDisconnect: null
  },
  stats: {
    incoming: 0,
    outgoing: 0,
    ignored: 0,
    errors: 0,
    commands: 0
  }
};

export const stateService = {
  getPublicState() {
    return { ...state, whatsapp: { ...state.whatsapp }, stats: { ...state.stats } };
  },

  update(partial) {
    Object.assign(state, partial);
    return this.getPublicState();
  },

  updateWhatsapp(partial) {
    state.whatsapp = { ...state.whatsapp, ...partial };
    return this.getPublicState();
  },

  updateSettings(settings) {
    const allowed = [
      'botEnabled',
      'ignoreGroups',
      'cooldownMs',
      'repeatedMessageWindowMs',
      'typingDelayMinMs',
      'typingDelayMaxMs',
      'replyApprovalEnabled',
      'imageUnderstandingEnabled',
      'personaPreset'
    ];

    for (const key of allowed) {
      if (settings[key] !== undefined) {
        state[key] = settings[key];
      }
    }

    return this.getPublicState();
  },

  increment(stat, amount = 1) {
    state.stats[stat] = (state.stats[stat] || 0) + amount;
    return this.getPublicState();
  }
};
