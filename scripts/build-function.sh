#!/bin/sh
# Copie le code partagé à côté de l'Edge Function avant déploiement.
cd "$(dirname "$0")/.."
cp js/sheet-rows.js js/money.js supabase/functions/sheets-sync/
