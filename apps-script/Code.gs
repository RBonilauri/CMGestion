/**
 * CMGestion → Google Sheets.
 * À coller dans Extensions > Apps Script du classeur, puis Déployer > Nouvelle application web
 * (Exécuter en tant que : moi ; Accès : tout le monde). Propriété du script SECRET = même valeur que dans Supabase.
 *
 * Corps POST JSON : { secret, sheet: 'Ventes'|'Virements', op: 'upsert'|'clear'|'tag', id, values, tags }
 * - chaque ligne gérée porte l'id de l'app en note sur la cellule A (Ventes) ou L (Virements)
 * - 'clear' vide le contenu au lieu de supprimer la ligne (les tableaux de droite partagent les lignes)
 */
var LAYOUT = { Ventes: { col: 1, width: 21 }, Virements: { col: 12, width: 3 } };

function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  if (body.secret !== PropertiesService.getScriptProperties().getProperty('SECRET')) return out_({ ok: false, error: 'secret' });
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    if (body.op === 'tag') return out_({ ok: true, tagged: tag_(body.tags) });
    var sh = SpreadsheetApp.getActive().getSheetByName(body.sheet);
    var lay = LAYOUT[body.sheet];
    if (!sh || !lay) return out_({ ok: false, error: 'onglet inconnu' });
    var row = findRow_(sh, lay.col, body.id);
    if (body.op === 'clear') {
      if (row) { sh.getRange(row, lay.col, 1, lay.width).clearContent(); sh.getRange(row, lay.col).clearNote(); }
      return out_({ ok: true, row: row });
    }
    if (!row) {
      row = lastFilledRow_(sh, lay.col) + 1;
      // Nouvelle ligne : reprend la mise en forme de la ligne du dessus (sinon Qte peut s'afficher en date).
      if (row > 2) sh.getRange(row - 1, lay.col, 1, lay.width).copyFormatToRange(sh, lay.col, lay.col + lay.width - 1, row, row);
    }
    var values = body.values.map(function (v) {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { var p = v.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
      if (typeof v === 'string') return v.replace(/\{r\}/g, row);
      return v;
    });
    sh.getRange(row, lay.col, 1, values.length).setValues([values]);
    sh.getRange(row, lay.col).setNote(body.id);
    return out_({ ok: true, row: row });
  } finally {
    lock.releaseLock();
  }
}

function findRow_(sh, col, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var notes = sh.getRange(2, col, last - 1, 1).getNotes();
  for (var i = 0; i < notes.length; i++) if (notes[i][0] === id) return i + 2;
  return 0;
}

function lastFilledRow_(sh, col) {
  var last = sh.getLastRow();
  var vals = sh.getRange(1, col, Math.max(last, 1), 1).getValues();
  for (var i = vals.length - 1; i >= 0; i--) if (vals[i][0] !== '' && vals[i][0] !== null) return i + 1;
  return 1;
}

// Pose les identifiants sur les lignes historiques, seulement si la valeur de contrôle correspond
// (acheteur en A pour Ventes, montant en M pour Virements) : une ligne déplacée depuis l'export est ignorée.
function tag_(tags) {
  var ss = SpreadsheetApp.getActive();
  var ok = 0, refused = [];
  tags.forEach(function (t) {
    var sh = ss.getSheetByName(t.sheet), col = LAYOUT[t.sheet].col;
    var actual = sh.getRange(t.row, t.sheet === 'Ventes' ? col : col + 1).getValue();
    var same = t.sheet === 'Ventes' ? String(actual).trim() === String(t.check).trim() : Math.abs(Number(actual) - Number(t.check)) < 0.005;
    if (same) { sh.getRange(t.row, col).setNote(t.id); ok++; } else refused.push(t.sheet + '!' + t.row);
  });
  return { ok: ok, refused: refused };
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
