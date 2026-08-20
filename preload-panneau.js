// ============================================================
// ComProxi — le pont du panneau du tray.
//
// Volontairement SÉPARÉ de preload.js : le panneau et la page
// principale ne font pas le même métier et n'ont pas besoin des mêmes
// portes. Un seul pont commun donnerait à chacun les fonctions de
// l'autre, sans raison.
//
// Ce que le panneau peut faire, et rien de plus :
//   - être averti des chiffres du jour ;
//   - demander un comptage ;
//   - demander l'ouverture de la fenêtre ;
//   - se refermer.
// Il ne lit aucune donnée, n'écrit nulle part, ne calcule rien.
//
// ⚠ À garder dans la liste "files" du package.json, sinon le panneau
//   s'ouvre vide et muet dans l'exécutable — sans message d'erreur.
// ============================================================
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('panneau', {

  surChiffres: function (fn) {
    ipcRenderer.on('panneau:chiffres', function (_e, c) { fn(c); });
  },

  compter: function (quoi) { ipcRenderer.send('panneau:compter', quoi); },

  ouvrir:  function () { ipcRenderer.send('panneau:ouvrir'); },

  fermer:  function () { ipcRenderer.send('panneau:fermer'); }

});
