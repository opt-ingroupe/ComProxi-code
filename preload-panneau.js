// ============================================================
// ComProxi — le pont du panneau du tray.
//
// Volontairement SÉPARÉ de preload.js : le panneau et la page
// principale ne font pas le même métier et n'ont pas besoin des mêmes
// portes. Un seul pont commun donnerait à chacun les fonctions de
// l'autre, sans raison.
//
// Ce que le panneau peut faire, et rien de plus :
//   - être averti des chiffres du jour ET de l'état de la journée ;
//   - demander un comptage ;
//   - demander l'annulation du dernier geste D'UNE catégorie ;
//   - demander à démarrer, mettre en pause ou terminer la journée ;
//   - demander l'ouverture de la fenêtre ;
//   - se refermer ;
//   - annoncer la hauteur dont il a besoin.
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

  // Annuler DANS SA CATÉGORIE : 'closure', 'prop' ou 'sale'. Canal à part
  // plutôt qu'un « compter('undo-…') » déguisé — compter et défaire sont
  // deux gestes, et les confondre rendrait le journal des messages
  // illisible le jour où il faudra comprendre ce qui s'est passé.
  annuler: function (quoi) { ipcRenderer.send('panneau:annuler', quoi); },

  // Piloter le temps : 'toggle' (démarrer / pause) ou 'end' (terminer).
  // Canal distinct de « compter » : ce n'est pas le même geste, et les
  // confondre rendrait le journal des messages illisible.
  piloter: function (quoi) { ipcRenderer.send('panneau:piloter', quoi); },

  // La fenêtre ne peut pas deviner la hauteur d'une page : c'est la page
  // qui la mesure et la dit.
  hauteur: function (h) { ipcRenderer.send('panneau:hauteur', h); },

  ouvrir:  function () { ipcRenderer.send('panneau:ouvrir'); },

  fermer:  function () { ipcRenderer.send('panneau:fermer'); }

});
