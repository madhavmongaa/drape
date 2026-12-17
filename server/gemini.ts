import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

// Read env inside a function: at import time Vite has not loaded .env.local yet.
const models = () => [
  process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
  process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite',
];

type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mime_type: 'image/jpeg' | 'image/png' | 'image/webp' };

export async function generateJson<T extends z.ZodType>(opts: {
  schema: T;
  system: string;
  input: Part[];
  thinking: 'low' | 'medium';
  timeoutMs: number;
}): Promise<z.infer<T>> {
  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let lastError: unknown;
  for (const model of models()) {
    try {
      const interaction = await client.interactions.create(
        {
          model,
          system_instruction: opts.system,
          input: opts.input,
          store: false,
          generation_config: { thinking_level: opts.thinking },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: z.toJSONSchema(opts.schema),
          },
        },
        { timeout: opts.timeoutMs, maxRetries: 0 },
      );
      return opts.schema.parse(JSON.parse(interaction.output_text ?? ''));
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
