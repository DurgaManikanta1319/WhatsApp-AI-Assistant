import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { stateService } from './state.service.js';

const openai = env.OPENAI_API_KEY ? new OpenAI({ apiKey: env.OPENAI_API_KEY }) : null;
const gemini = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;

const personaInstructions = {
  friendly: 'Use a warm, friendly personal tone.',
  professional: 'Use a calm, professional tone. Keep it polite and practical.',
  telugu_friend: 'Reply like a Telugu friend. Use Telugu or natural Tenglish when the user does.',
  study: 'Act like a patient study helper. Explain briefly and clearly.',
  short: 'Reply with the shortest natural response possible.'
};

function buildInstructions({ contactName, mode = 'normal', notes = '', persona = 'friendly' }) {
  const modeLine = {
    normal: 'Reply like a helpful personal assistant.',
    study: 'Act as a concise study assistant. Explain only what helps the learner.',
    reminder: 'Help with reminders and planning, but do not claim a reminder was scheduled unless the app confirms it.'
  }[mode] || 'Reply like a helpful personal assistant.';

  return [
    'You are replying to a personal WhatsApp message for the account owner.',
    'Keep replies short, natural, friendly, and human-like.',
    `Maximum reply length is ${env.MAX_REPLY_CHARS} characters.`,
    'Do not spam, advertise, manipulate, or send repeated promotional text.',
    'If the message is unclear, ask one short clarifying question.',
    'Never mention that you are an automated system unless directly asked.',
    `Contact name: ${contactName || 'Unknown contact'}.`,
    personaInstructions[persona] || personaInstructions.friendly,
    modeLine,
    notes ? `Personal notes for this contact: ${notes}` : ''
  ].filter(Boolean).join('\n');
}

function buildInput({ message, history }) {
  const historyLines = history
    .slice(-8)
    .map((item) => `${item.role === 'assistant' ? 'Assistant' : 'Contact'}: ${item.text}`)
    .join('\n');

  return [
    historyLines ? `Recent conversation:\n${historyLines}` : '',
    `New WhatsApp message:\n${message}`
  ].filter(Boolean).join('\n\n');
}

export const aiService = {
  getLocalReply(message = '') {
    const normalized = message
      .trim()
      .toLowerCase()
      .replace(/[!?.\s]+$/g, '')
      .replace(/\s+/g, ' ');

    const greetingReplies = new Map([
      ['hi', 'Hi'],
      ['hii', 'Hi'],
      ['hiii', 'Hi'],
      ['hello', 'Hello'],
      ['hey', 'Hey'],
      ['hey there', 'Hey'],
      ['good morning', 'Good morning'],
      ['good afternoon', 'Good afternoon'],
      ['good evening', 'Good evening'],
      ['good night', 'Good night']
    ]);

    return greetingReplies.get(normalized) || null;
  },

  async generateReply({ contactName, message, history = [], mode = 'normal', notes = '', persona, media }) {
    if (media?.data) {
      return this.generateImageReply({ contactName, message, history, mode, notes, persona, media });
    }

    if (env.AI_PROVIDER === 'gemini') {
      return this.generateGeminiReply({ contactName, message, history, mode, notes, persona });
    }

    if (env.AI_PROVIDER === 'ollama') {
      return this.generateOllamaReply({ contactName, message, history, mode, notes, persona });
    }

    return this.generateOpenAiReply({ contactName, message, history, mode, notes, persona });
  },

  async generateOpenAiReply({ contactName, message, history = [], mode = 'normal', notes = '', persona = env.PERSONA_PRESET }) {
    if (!openai) {
      stateService.update({ aiStatus: 'missing_api_key' });
      return null;
    }

    stateService.update({ aiStatus: 'thinking' });

    try {
      const response = await openai.responses.create({
        model: env.OPENAI_MODEL,
        instructions: buildInstructions({ contactName, mode, notes, persona }),
        input: buildInput({ message, history }),
        max_output_tokens: 120
      });

      const reply = (response.output_text || '').trim().slice(0, env.MAX_REPLY_CHARS);
      stateService.update({ aiStatus: 'ready' });
      return reply || 'Okay, got it.';
    } catch (error) {
      logger.error('OpenAI reply generation failed', { error: error.message });
      stateService.increment('errors');
      stateService.update({ aiStatus: 'error' });
      return null;
    }
  },

  async generateOllamaReply({ contactName, message, history = [], mode = 'normal', notes = '', persona = env.PERSONA_PRESET }) {
    stateService.update({ aiStatus: 'thinking' });

    try {
      const response = await fetch(`${env.OLLAMA_BASE_URL}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.OLLAMA_MODEL,
          prompt: buildInput({ message, history }),
          system: buildInstructions({ contactName, mode, notes, persona }),
          stream: false,
          options: {
            num_predict: 120,
            temperature: 0.7
          }
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama returned ${response.status}`);
      }

      const data = await response.json();
      const reply = (data.response || '').trim().slice(0, env.MAX_REPLY_CHARS);
      stateService.update({ aiStatus: 'ready' });
      return reply || 'Okay, got it.';
    } catch (error) {
      logger.error('Ollama reply generation failed', { error: error.message });
      stateService.increment('errors');
      stateService.update({ aiStatus: 'error' });
      return null;
    }
  },

  async generateGeminiReply({ contactName, message, history = [], mode = 'normal', notes = '', persona = env.PERSONA_PRESET }) {
    if (!gemini) {
      stateService.update({ aiStatus: 'missing_gemini_key' });
      return null;
    }

    stateService.update({ aiStatus: 'thinking' });

    try {
      const response = await gemini.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: buildInput({ message, history }),
        config: {
          systemInstruction: buildInstructions({ contactName, mode, notes, persona }),
          maxOutputTokens: 120
        }
      });

      const reply = (response.text || '').trim().slice(0, env.MAX_REPLY_CHARS);
      stateService.update({ aiStatus: 'ready' });
      return reply || 'Okay, got it.';
    } catch (error) {
      logger.error('Gemini reply generation failed', { error: error.message });
      stateService.increment('errors');
      stateService.update({ aiStatus: 'error' });
      return null;
    }
  },

  async generateImageReply({ contactName, message, history = [], mode = 'normal', notes = '', persona = env.PERSONA_PRESET, media }) {
    const prompt = buildInput({
      message: message || 'The contact sent an image. Describe it briefly and reply naturally.',
      history
    });
    const instructions = buildInstructions({ contactName, mode, notes, persona });

    if (env.AI_PROVIDER === 'gemini') {
      if (!gemini) {
        stateService.update({ aiStatus: 'missing_gemini_key' });
        return null;
      }

      stateService.update({ aiStatus: 'thinking' });
      try {
        const response = await gemini.models.generateContent({
          model: env.GEMINI_MODEL,
          contents: [{
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType: media.mimetype, data: media.data } }
            ]
          }],
          config: {
            systemInstruction: instructions,
            maxOutputTokens: 120
          }
        });
        const reply = (response.text || '').trim().slice(0, env.MAX_REPLY_CHARS);
        stateService.update({ aiStatus: 'ready' });
        return reply || 'Nice image.';
      } catch (error) {
        logger.error('Gemini image reply generation failed', { error: error.message });
        stateService.increment('errors');
        stateService.update({ aiStatus: 'error' });
        return null;
      }
    }

    if (env.AI_PROVIDER === 'openai') {
      if (!openai) {
        stateService.update({ aiStatus: 'missing_api_key' });
        return null;
      }

      stateService.update({ aiStatus: 'thinking' });
      try {
        const response = await openai.responses.create({
          model: env.OPENAI_MODEL,
          instructions,
          input: [{
            role: 'user',
            content: [
              { type: 'input_text', text: prompt },
              { type: 'input_image', image_url: `data:${media.mimetype};base64,${media.data}` }
            ]
          }],
          max_output_tokens: 120
        });
        const reply = (response.output_text || '').trim().slice(0, env.MAX_REPLY_CHARS);
        stateService.update({ aiStatus: 'ready' });
        return reply || 'Nice image.';
      } catch (error) {
        logger.error('OpenAI image reply generation failed', { error: error.message });
        stateService.increment('errors');
        stateService.update({ aiStatus: 'error' });
        return null;
      }
    }

    stateService.update({ aiStatus: 'image_not_supported_by_provider' });
    return null;
  }
};
