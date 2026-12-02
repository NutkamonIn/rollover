import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema, getDb, listCategories } from '@/lib/db';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  const { id } = await context.params;
  const db = getDb();
  await db.execute({ sql: `DELETE FROM categories WHERE id = ?`, args: [id] });

  const categories = await listCategories();
  return Response.json({ categories });
}
