import { generateJson } from './gemini.js';
import { checkRateLimit, isAllowedOrigin } from './rateLimit.js';
import { AnalyzeRequest, TagResult } from './schemas.js';

const ANALYZE_PROMPT = `You catalogue garments for a fashion archive. Look at the main garment in the photo and ignore people, props and background.
- name: 2 to 5 words, cut or fabric first, like "Boxy Waxed Cropped Jacket". No brand names.
- fabricGuess: the most likely fabric from visible texture, like "Heavy cotton canvas".
- warmth: light for summer weight, mid for most seasons, heavy for winter.
- occasions: 1 to 3 that truly fit.
- stylingNote: one sentence under 120 characters that names a specific cut, length or colour to pair it with.
Plain words. Do not use: effortless, elevate, timeless, curated, chic, vibe, versatile, statement.
If the photo has no garment, use the name "Unclear photo".`;

export async function handleAnalyze(request: Request): Promise<Response> {
  if (!isAllowedOrigin(request)) {
    return Response.json({ ok: false, reason: 'FORBIDDEN_ORIGIN' }, { status: 403 });
  }
  if (!checkRateLimit(request)) {
    return Response.json({ ok: false, reason: 'RATE_LIMITED' }, { status: 429 });
  }
  if (!process.env.GEMINI_API_KEY) {
    return Response.json({ ok: false, reason: 'NO_KEY' });
  }
  const body = AnalyzeRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ ok: false, reason: 'BAD_REQUEST' }, { status: 400 });
  }
  try {
    const data = await generateJson({
      schema: TagResult,
      system: ANALYZE_PROMPT,
      thinking: 'low',
      timeoutMs: 20_000,
      input: [
        { type: 'text', text: 'Tag this garment.' },
        { type: 'image', data: body.data.imageBase64, mime_type: body.data.mimeType },
      ],
    });
    return Response.json({ ok: true, data });
  } catch (error) {
    console.error('[analyze]', error instanceof Error ? error.message : error);
    return Response.json({ ok: false, reason: 'AI_FAILED' });
  }
}
