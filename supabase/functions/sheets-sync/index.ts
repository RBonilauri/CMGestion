// Appelée par les triggers pg_net sur orders / payments : recopie la ligne dans le Google Sheets.
// Paramètres lus dans la table privée app_config : sync_secret (en-tête x-sync-secret envoyé par la base),
// sheets_url et sheets_secret (application web Apps Script). Aucun secret à saisir dans le tableau de bord.
// sheet-rows.js et money.js sont copiés à côté au déploiement (scripts/build-function.sh).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { ventesRow, virementsRow } from './sheet-rows.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

// Relu à chaque appel : une URL Apps Script changée est prise en compte tout de suite.
async function config(): Promise<Record<string, string>> {
  const { data, error } = await db.from('app_config').select('key, value');
  if (error) throw error;
  return Object.fromEntries((data || []).map((r: any) => [r.key, r.value]));
}

async function callSheet(c: Record<string, string>, payload: Record<string, unknown>) {
  const res = await fetch(c.sheets_url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: c.sheets_secret, ...payload }),
    redirect: 'follow',
  });
  const out = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!out.ok) throw new Error(out.error || 'échec Apps Script');
  return out;
}

Deno.serve(async (req) => {
  const c = await config();
  if (!c.sync_secret || req.headers.get('x-sync-secret') !== c.sync_secret) return new Response('forbidden', { status: 403 });
  const { table, op, id } = await req.json();
  const sheet = table === 'orders' ? 'Ventes' : 'Virements';
  try {
    if (op === 'DELETE') {
      await callSheet(c, { sheet, op: 'clear', id });
      return Response.json({ ok: true });
    }
    let values;
    if (table === 'orders') {
      const { data: o, error } = await db.from('orders').select('*, allocations(*), order_lines(*)').eq('id', id).single();
      if (error) throw error;
      values = ventesRow(
        { buyer: o.buyer, date: o.date, game: o.game, articleCount: o.article_count, priceCents: o.price_cents,
          shippingCents: o.shipping_cents, refundCents: o.refund_cents, shipper: o.shipper, remark: o.remark },
        o.allocations.map((a: any) => ({ accountId: a.account_id, grossCents: a.gross_cents })),
        (o.order_lines || []).map((l: any) => ({ qty: l.qty, unitCents: l.unit_cents, accountId: l.account_id, game: l.game })),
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
    await callSheet(c, { sheet, op: 'upsert', id, values });
    await db.from(table).update({ sync_status: 'ok' }).eq('id', id);
    return Response.json({ ok: true });
  } catch (e) {
    if (op === 'DELETE') await db.from('sync_failures').insert({ table_name: table, record_id: id, op, error: String(e) });
    else await db.from(table).update({ sync_status: 'error' }).eq('id', id);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
