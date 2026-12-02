import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema } from '@/lib/db';
import { buildMonthSummaryPayload } from '@/lib/summary-service';

export async function GET(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  try {
    await ensureSchema();
    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month');
    const trendMonths = Number(searchParams.get('trendMonths') ?? '6');
    const payload = await buildMonthSummaryPayload({
      month,
      trendMonths: Number.isFinite(trendMonths) ? trendMonths : 6,
    });
    return Response.json(payload);
  } catch (error) {
    console.error('GET /api/summary error:', error);
    return Response.json(
      { error: 'ไม่สามารถโหลดข้อมูลสรุปได้' },
      { status: 500 }
    );
  }
}
