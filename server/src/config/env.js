import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const envBoolean = (defaultValue) => z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
  }
  return Boolean(value);
}, z.boolean()).default(defaultValue);

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_SECRET: z.string().default('development-secret-change-me'),
  NODE_ENV: z.string().default('development'),
  BASIC_AUTH_USER: z.string().default('admin'),
  BASIC_AUTH_PASSWORD: z.string().default('change_me_now'),
  DISABLE_BASIC_AUTH: envBoolean(false),
  AI_PROVIDER: z.enum(['openai', 'gemini', 'ollama']).default('openai'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().default('llama3.1'),
  MONGODB_URI: z.string().optional().default(''),
  IGNORE_GROUPS: envBoolean(true),
  BOT_ENABLED: envBoolean(false),
  COOLDOWN_MS: z.coerce.number().default(90_000),
  REPEATED_MESSAGE_WINDOW_MS: z.coerce.number().default(300_000),
  TYPING_DELAY_MIN_MS: z.coerce.number().default(1_800),
  TYPING_DELAY_MAX_MS: z.coerce.number().default(5_500),
  MAX_MEMORY_MESSAGES: z.coerce.number().default(12),
  MAX_REPLY_CHARS: z.coerce.number().default(320),
  REPLY_APPROVAL_ENABLED: envBoolean(false),
  IMAGE_UNDERSTANDING_ENABLED: envBoolean(false),
  PERSONA_PRESET: z.enum(['friendly', 'professional', 'telugu_friend', 'study', 'short']).default('friendly'),
  ALLOW_OUTBOUND_API_SEND: envBoolean(false)
});

export const env = schema.parse(process.env);
