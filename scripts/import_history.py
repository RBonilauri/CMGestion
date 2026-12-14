#!/usr/bin/env python3
"""Import ponctuel de CM_GESTION.xlsx (onglets Ventes et Virements) vers Supabase.

  python3 scripts/import_history.py CM_GESTION.xlsx --check   # contrôles, rien d'écrit
  python3 scripts/import_history.py CM_GESTION.xlsx           # écrit history.sql + history-notes.json

Les parts des colonnes J–S sont reprises telles quelles ; la commission est calculée avec les taux
en vigueur (supabase/seed.sql) et va à la cagnotte. Les écarts avec « À percevoir » se règlent
ensuite par des ajustements dans l'écran Raccord.
"""
import json
import re
import sys
import uuid
from datetime import date, datetime

import openpyxl

PART_COLS = {'J': 'lolo', 'K': 'vico', 'L': 'commun', 'M': 'coco', 'N': 'orel', 'O': 'macron', 'P': 'rv', 'Q': 'ju', 'R': 'raf', 'S': 'yoyo'}
RATES = {'coco': .20, 'macron': .20, 'orel': .15, 'vico': .15, 'ju': .15, 'vb': .15, 'lolo': .05, 'raf': .15, 'yoyo': .15}
NAME_TO_ID = {'lolo': 'lolo', 'vico': 'vico', 'coco': 'coco', 'orel': 'orel', 'macron': 'macron', 'ju': 'ju',
              'raf': 'raf', 'yoyo': 'yoyo', 'rv': 'rv', 'vb': 'vb', 'magic': 'vb'}
SHIPPER = {'R': 'raf', 'Y': 'yoyo'}


def cents(v):
    if v in (None, ''):
        return 0
    return int(round(float(v) * 100))


def col(c):
    return ord(c) - 65


def iso(d):
    return d.date().isoformat() if isinstance(d, datetime) else d.isoformat() if isinstance(d, date) else None


def read_orders(ws):
    orders, problems = [], []
    for r, row in enumerate(ws.iter_rows(min_row=2, max_col=21, values_only=True), start=2):
        if not row[0] or not isinstance(row[1], (datetime, date)):
            continue
        game = row[col('C')]
        price, ship = cents(row[col('E')]), cents(row[col('F')])
        profit = price - ship
        if game == 'YGO':
            gross = {'cagnotte': profit}
        elif game == 'MTG':
            gross = {'vb': profit}
        else:
            gross = {acc: cents(row[col(c)]) for c, acc in PART_COLS.items() if cents(row[col(c)])}
            if abs(sum(gross.values()) - profit) > 1:
                problems.append(f'ligne {r} ({row[0]}) : parts {sum(gross.values())/100:.2f} ≠ bénéfice {profit/100:.2f}')
        allocations = []
        for acc, g in gross.items():
            rate = RATES.get(acc, 0) if game != 'YGO' else 0
            com = round(g * rate)
            allocations.append({'account_id': acc, 'gross_cents': g, 'rate': rate, 'commission_cents': com, 'net_cents': g - com})
        qty = row[col('D')]
        orders.append({
            'row': r, 'id': str(uuid.uuid4()), 'buyer': str(row[0]).strip(), 'date': iso(row[1]), 'game': game,
            'article_count': int(qty) if isinstance(qty, (int, float)) else None,
            'price_cents': price, 'shipping_cents': ship, 'shipper': SHIPPER.get(row[col('T')], 'raf'),
            'remark': row[col('U')] or None, 'allocations': allocations,
        })
    return orders, problems


def read_payments(ws):
    payments, problems, last_date = [], [], None
    for r, row in enumerate(ws.iter_rows(min_row=2, min_col=12, max_col=14, values_only=True), start=2):
        d, amount, label = row
        if amount in (None, ''):
            continue
        if not isinstance(d, (datetime, date)):
            problems.append(f'Virements ligne {r} : pas de date pour {amount} « {label} », date précédente utilisée')
            d = last_date
        last_date = d
        label = str(label or '').strip()
        m = re.match(r'^(PCG|FDP|YGO)\s*-\s*(\S+)', label, re.I)
        if m and m[1].upper() == 'YGO':
            kind, acc = 'part', 'cagnotte'  # part de la cagnotte versée (bénéfice YGO)
        elif m:
            kind = 'part' if m[1].upper() == 'PCG' else 'fdp'
            acc = NAME_TO_ID.get(m[2].lower())
        elif label.lower() in NAME_TO_ID:
            kind, acc = 'part', NAME_TO_ID[label.lower()]
        else:
            kind, acc = 'achat', None
        if kind != 'achat' and not acc:
            problems.append(f'Virements ligne {r} : receveur inconnu « {label} » → achat')
            kind = 'achat'
        payments.append({'row': r, 'id': str(uuid.uuid4()), 'date': iso(d), 'amount_cents': cents(amount),
                         'kind': kind, 'account_id': acc, 'label': label})
    return payments, problems


def q(v):
    if v is None:
        return 'null'
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def to_sql(orders, payments):
    out = ['begin;', 'alter table public.orders disable trigger orders_sheets;', 'alter table public.payments disable trigger payments_sheets;']
    for o in orders:
        out.append('insert into public.orders (id,buyer,date,game,article_count,price_cents,shipping_cents,shipper,remark,sync_status) values ('
                   + ','.join(q(o[k]) for k in ['id', 'buyer', 'date', 'game', 'article_count', 'price_cents', 'shipping_cents', 'shipper', 'remark'])
                   + ",'ok');")
        for a in o['allocations']:
            out.append('insert into public.allocations (order_id,account_id,gross_cents,rate,commission_cents,net_cents) values ('
                       + ','.join(q(x) for x in [o['id'], a['account_id'], a['gross_cents'], a['rate'], a['commission_cents'], a['net_cents']]) + ');')
    for p in payments:
        out.append('insert into public.payments (id,date,amount_cents,kind,account_id,label,sync_status) values ('
                   + ','.join(q(p[k]) for k in ['id', 'date', 'amount_cents', 'kind', 'account_id', 'label']) + ",'ok');")
    out += ['alter table public.orders enable trigger orders_sheets;', 'alter table public.payments enable trigger payments_sheets;', 'commit;']
    return '\n'.join(out) + '\n'


def notes_for(orders, payments):
    """Notes à poser dans le Sheets, avec une valeur de contrôle (acheteur en A, montant en M)
    que l'Apps Script compare avant d'écrire : une ligne déplacée depuis l'export est refusée."""
    return [{'sheet': 'Ventes', 'row': o['row'], 'id': o['id'], 'check': o['buyer']} for o in orders] + \
           [{'sheet': 'Virements', 'row': p['row'], 'id': p['id'], 'check': p['amount_cents'] / 100} for p in payments]


def main():
    path = sys.argv[1]
    wb = openpyxl.load_workbook(path, data_only=True)
    orders, p1 = read_orders(wb['Ventes'])
    payments, p2 = read_payments(wb['Virements'])
    games = {}
    for o in orders:
        games[o['game']] = games.get(o['game'], 0) + 1
    print(f'{len(orders)} commandes {games}')
    print(f"Σ prix {sum(o['price_cents'] for o in orders)/100:.2f} € · Σ FDP {sum(o['shipping_cents'] for o in orders)/100:.2f} €")
    print(f'{len(payments)} versements ({sum(p["amount_cents"] for p in payments)/100:.2f} €) : '
          + ', '.join(f"{k} {sum(1 for p in payments if p['kind']==k)}" for k in ['part', 'fdp', 'achat']))
    for p in p1 + p2:
        print('⚠', p)
    if '--check' in sys.argv:
        return
    open('history.sql', 'w', encoding='utf-8').write(to_sql(orders, payments))
    notes = notes_for(orders, payments)
    json.dump(notes, open('history-notes.json', 'w'), indent=0)
    print('écrit history.sql et history-notes.json')


if __name__ == '__main__':
    main()
