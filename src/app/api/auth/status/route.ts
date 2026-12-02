import type { NextRequest } from 'next/server';
import { isAuthEnabled, isAuthenticated } from '@/lib/auth';
import { getAiProviderStatus } from '@/lib/slip-parser';

export async function GET(req: NextRequest) {
  const authEnabled = isAuthEnabled();
  const authenticated = isAuthenticated(req);
  const shortcutConfigured = Boolean((process.env.SHORTCUT_TOKEN ?? '').trim());
  const aiStatus = getAiProviderStatus();

  return Response.json({
    authEnabled,
    authenticated,
    shortcutConfigured,
    aiConfigured: aiStatus.configured,
    aiProvider: aiStatus.provider,
    aiModel: aiStatus.model,
  });
}
