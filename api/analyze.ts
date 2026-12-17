import { handleAnalyze } from '../server/analyze.js';

export function POST(request: Request): Promise<Response> {
  return handleAnalyze(request);
}
