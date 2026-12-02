import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema, getDb, listCategories } from '@/lib/db';

export async function GET(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  const categories = await listCategories();
  return Response.json({ categories });
}

export async function POST(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  let body: { name?: string; type?: string; icon?: string; color?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const name = String(body.name ?? '').trim();
  const type = body.type === 'income' ? 'income' : 'expense';
  const icon = String(body.icon ?? '').trim() || (type === 'income' ? '💰' : '📦');
  const color = String(body.color ?? '').trim() || (type === 'income' ? '#10b981' : '#64748b');

  if (!name) {
    return Response.json({ error: 'กรุณาระบุชื่อหมวดหมู่' }, { status: 400 });
  }

  const id = `cat_${crypto.randomUUID()}`;
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO categories (id, name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, 99)`,
    args: [id, name, type, icon, color],
  });

  const categories = await listCategories();
  return Response.json({ categories }, { status: 201 });
}
