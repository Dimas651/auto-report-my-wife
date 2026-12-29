import {
  handleExpandBackground,
  handleExtractParameters,
  handleGenerateConclusion,
  handlePolishResult,
} from '../../server/aiHandlers';

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, {status: 204});
  }
  if (req.method !== 'POST') {
    return jsonResponse(405, {error: 'Metode HTTP tidak didukung. Gunakan POST.'});
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, {error: 'Format request JSON tidak valid.'});
  }

  const pathname = new URL(req.url).pathname.replace(/\/+$/, '');

  if (pathname.endsWith('/expand-background')) {
    const result = await handleExpandBackground(body);
    return jsonResponse(result.status, result.body);
  }
  if (pathname.endsWith('/polish-result')) {
    const result = await handlePolishResult(body);
    return jsonResponse(result.status, result.body);
  }
  if (pathname.endsWith('/generate-conclusion')) {
    const result = await handleGenerateConclusion(body);
    return jsonResponse(result.status, result.body);
  }
  if (pathname.endsWith('/extract-parameters')) {
    const result = await handleExtractParameters(body);
    return jsonResponse(result.status, result.body);
  }

  return jsonResponse(404, {error: `Endpoint AI tidak ditemukan: ${pathname}`});
}

export const config = {
  path: '/api/ai/*',
};
