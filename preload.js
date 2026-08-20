// ============================================================
// ComProxi — le pont entre les deux moitiés du programme.
//
// POURQUOI CE FICHIER EXISTE
// L'application est faite de deux moitiés qui, jusqu'au 2026-08-20,
// ne se parlaient pas du tout :
//   - main.js        possède la fenêtre et l'icône du tray, mais ne
//                    sait rien des chiffres de la journée ;
//   - Compteur-Proxi.html contient les compteurs et les données, mais
//                    ne peut pas toucher au tray.
// Compter une clôture depuis le tray exige donc un canal entre les
// deux. C'est ce fichier, et il ne fait que ça.
//
// CE QU'IL N'OUVRE PAS
// L'isolation reste entière : contextIsolation:true et
// nodeIntegration:false ne changent pas. La page ne reçoit PAS l'accès
// au système — elle reçoit exactement deux fonctions, listées ci-
// dessous, et rien d'autre. Pas de lecture de fichier, pas de réseau,
// pas d'exécution de commande.
//
// ⚠ Ce fichier doit rester dans la liste "files" du package.json,
//   sinon l'exécutable ne l'embarque pas et le tray devient inerte
//   — sans message d'erreur.
// ============================================================
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('comproxi', {

  // Le tray demande une action ("closure", "prop" ou "sale") ;
  // la page décide si elle l'exécute — voir Compteur-Proxi.html.
  surAction: function (fn) {
    ipcRenderer.on('comproxi:action', function (_e, quoi) { fn(quoi); });
  },

  // La page annonce ses chiffres du moment ; le tray s'en sert pour
  // son menu et son infobulle. Sens unique, aucune réponse attendue.
  publierChiffres: function (c) {
    ipcRenderer.send('comproxi:chiffres', c);
  }

});
