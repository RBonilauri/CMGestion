// Appelée par les triggers pg_net sur orders / payments : recopie la ligne dans le Google Sheets.
// Variables : SHEETS_URL, SHEETS_SECRET (Apps Script), SYNC_SECRET (en-tête x-sync-secret envoyé par la base).
// sheet-rows.js et money.js sont copiés à côté au déploiement (scripts/build-function.sh).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { ventesRow, virementsRow } from './sheet-rows.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function callSheet(payload: Record<string, unknown>) {
  const res = await fetch(Deno.env.get('SHEETS_URL')!, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: Deno.env.get('SHEETS_SECRET'), ...payload }),
    redirect: 'follow',
  });
  const out = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!out.ok) throw new Error(out.error || 'échec Apps Script');
  return out;
}

Deno.serve(async (req) => {
  if (req.headers.get('x-sync-secret') !== Deno.env.get('SYNC_SECRET')) return new Response('forbidden', { status: 403 });
  const { table, op, id } = await req.json();
  const sheet = table === 'orders' ? 'Ventes' : 'Virements';
  try {
    if (op === 'DELETE') {
      await callSheet({ sheet, op: 'clear', id });
      return Response.json({ ok: true });
    }
    let values;
    if (table === 'orders') {
      const { data: o, error } = await db.from('orders').select('*, allocations(*)').eq('id', id).single();
      if (error) throw error;
      values = ventesRow(
        { buyer: o.buyer, date: o.date, game: o.game, articleCount: o.article_count, priceCents: o.price_cents,
          shippingCents: o.shipping_cents, refundCents: o.refund_cents, shipper: o.shipper, remark: o.remark },
        o.allocations.map((a: any) => ({ accountId: a.account_id, grossCents: a.gross_cents })),
      );
    } else {
      const [{ data: p, error }, { data: accounts }] = await Promise.all([
        db.from('payments').select('*').eq('id', id).single(),
        db.from('accounts').select('id,name'),
      ]);
      if (error) throw error;
      const names = Object.fromEntries((accounts || []).map((a: any) => [a.id, a.name]));
      values = virementsRow({ date: p.date, amountCents: p.amount_cents, kind: p.kind, accountId: p.account_id, label: p.label }, names);
    }
    await callSheet({ sheet, op: 'upsert', id, values });
    await db.from(table).update({ sync_status: 'ok' }).eq('id', id);
    return Response.json({ ok: true });
  } catch (e) {
    if (op === 'DELETE') await db.from('sync_failures').insert({ table_name: table, record_id: id, op, error: String(e) });
    else await db.from(table).update({ sync_status: 'error' }).eq('id', id);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
