import { handleStyle } from '../server/style.js';

export function POST(request: Request): Promise<Response> {
  return handleStyle(request);
}
