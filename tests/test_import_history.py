# python3 tests/test_import_history.py CM_GESTION.xlsx — chaque note de tag porte une valeur de contrôle.
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'scripts'))
import openpyxl, import_history as ih

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
orders, _ = ih.read_orders(wb['Ventes'])
payments, _ = ih.read_payments(wb['Virements'])
notes = ih.notes_for(orders, payments)
v = next(n for n in notes if n['sheet'] == 'Ventes')
assert v['check'] == orders[0]['buyer'] and v['row'] == orders[0]['row'], v
w = next(n for n in notes if n['sheet'] == 'Virements')
assert w['check'] == payments[0]['amount_cents'] / 100, w
print('OK notes avec contrôle', len(notes))
