// Accès Supabase.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { fromDbOrder, toDbOrder, fromDbLine, toDbLine, fromDbPayment, toDbPayment, toDbAllocation } from './rows.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true } });

const check = ({ data, error }) => { if (error) throw error; return data; };

export async function session() { return (await sb.auth.getSession()).data.session; }
export async function signIn(email, password) { check(await sb.auth.signInWithPassword({ email, password })); }
export async function signOut() { await sb.auth.signOut(); }

export async function currentProfile() {
  const s = await session();
  if (!s) return null;
  return check(await sb.from('profiles').select('role, display_name').eq('user_id', s.user.id).maybeSingle());
}

// Lecture paginée (Supabase renvoie 1000 lignes max par requête).
async function all(table, select, order) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await sb.from(table).select(select).order(order, { ascending: true }).range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export async function loadAll() {
  const [accounts, rates, orders, payments, cm, referrals] = await Promise.all([
    all('accounts', '*', 'id'),
    all('rates', '*', 'effective_from'),
    all('orders', '*, allocations(*)', 'date'),
    all('payments', '*', 'date'),
    sb.from('cm_balance').select('*').order('noted_at', { ascending: false }).limit(1).then(check),
    all('referrals', '*', 'effective_from'),
  ]);
  return {
    accounts,
    rates: rates.map((r) => ({ id: r.id, accountId: r.account_id, rate: Number(r.rate), effectiveFrom: r.effective_from })),
    orders: orders.map(fromDbOrder),
    payments: payments.map(fromDbPayment),
    referrals: referrals.map((r) => ({ id: r.id, fromAccount: r.from_account, toAccount: r.to_account, rate: Number(r.rate), source: r.source, effectiveFrom: r.effective_from })),
    cmBalance: cm[0] ? { amountCents: cm[0].amount_cents, notedAt: cm[0].noted_at } : null,
  };
}

export async function loadLines(orderId) {
  return check(await sb.from('order_lines').select('*').eq('order_id', orderId).order('id')).map(fromDbLine);
}

export async function saveOrder({ order, lines, allocations }) {
  return check(await sb.rpc('save_order', { p_order: toDbOrder(order), p_lines: lines.map(toDbLine), p_allocations: allocations.map(toDbAllocation) }));
}
export async function deleteOrder(id) { check(await sb.from('orders').delete().eq('id', id)); }
export async function findOrderByNo(no) {
  return check(await sb.from('orders').select('id, date, buyer, created_by').eq('cm_order_no', no).maybeSingle());
}

export async function savePayment(p) {
  const row = toDbPayment(p);
  if (!row.id) delete row.id;
  return check(await sb.from('payments').upsert(row).select().single());
}
export async function deletePayment(id) { check(await sb.from('payments').delete().eq('id', id)); }

export async function saveCmBalance(cents) { check(await sb.from('cm_balance').insert({ amount_cents: cents })); }
export async function saveRate({ accountId, rate, effectiveFrom }) {
  check(await sb.from('rates').upsert({ account_id: accountId, rate, effective_from: effectiveFrom }, { onConflict: 'account_id,effective_from' }));
}
export async function saveReferral({ fromAccount, toAccount, rate, source, effectiveFrom }) {
  check(await sb.from('referrals').upsert({ from_account: fromAccount, to_account: toAccount, rate, source, effective_from: effectiveFrom }, { onConflict: 'from_account,to_account,effective_from' }));
}
export async function saveAccount(a) { check(await sb.from('accounts').upsert(a)); }
export async function resync(table, id) { check(await sb.rpc('resync', { p_table: table, p_id: id })); }
export async function syncFailures() { return check(await sb.from('sync_failures').select('*').order('failed_at')); }
export async function resendFailure(id) { check(await sb.rpc('resend_failure', { p_id: id })); }
