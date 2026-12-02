export const cloudflareAppOrigin = 'https://opspilot-web-srr.pages.dev';
const vercelAppOrigin = 'https://opspilot-mu-six.vercel.app';

export type OpsPilotOrigin =
  | typeof cloudflareAppOrigin
  | typeof vercelAppOrigin;

export function isOpsPilotOrigin(
  origin: string | null,
): origin is OpsPilotOrigin {
  return origin === cloudflareAppOrigin || origin === vercelAppOrigin;
}

export function getOpsPilotOrigin(req: Request): OpsPilotOrigin | null {
  const origin = req.headers.get('Origin');
  return isOpsPilotOrigin(origin) ? origin : null;
}

export function appCors(req: Request): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  const origin = getOpsPilotOrigin(req);
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

export function appJson(cors: Record<string, string>) {
  return (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
}
