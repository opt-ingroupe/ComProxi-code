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
// ⚠ CE QU'IL OUVRE DEPUIS LE 2026-08-21, ET QUI EST NOUVEAU
// « demarrageWindows » est la première et la seule fonction de ce pont qui
// touche à Windows au-delà de l'application : elle pose ou retire l'entrée
// de démarrage automatique. Elle est nommée, elle fait UNE chose, et elle ne
// prend qu'un oui/non. Ce n'est pas un accès au système — et le registre des
// verrous interdit toujours d'en ouvrir un « puisque le canal existe déjà ».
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
  // Faire apparaître la fenêtre. Sert quand une question doit être posée
  // à l'utilisateur alors qu'il compte depuis le tray : sans ça, la
  // fenêtre reste masquée et le clic paraît mort.
  montrerFenetre: function () {
    ipcRenderer.send('comproxi:montrer');
  },

  // Lancement au démarrage de Windows. Deux fonctions, pas une de plus :
  // savoir si c'est actif, et le régler. Aucune autre écriture système.
  demarrageWindows: {
    lire:   function ()      { return ipcRenderer.invoke('comproxi:demarrage-lire'); },
    regler: function (actif) { return ipcRenderer.invoke('comproxi:demarrage-regler', !!actif); }
  },

  publierChiffres: function (c) {
    ipcRenderer.send('comproxi:chiffres', c);
  },

  // ⚠ LA MISE À JOUR — le premier canal de ce pont qui touche au RÉSEAU,
  // ouvert le 2026-08-24 sur décision explicite de Clément.
  // Trois fonctions nommées, et pas une de plus : demander s'il existe
  // une version plus récente, la télécharger, l'installer. Chacune est
  // déclenchée par un CLIC — rien ne part tout seul, jamais.
  // Ce n'est toujours PAS un accès réseau générique : la page ne peut
  // pas choisir une adresse, ni envoyer quoi que ce soit. L'interdit du
  // registre des verrous tient — on n'ouvre pas d'accès générique au
  // système ni au réseau « puisque le canal existe déjà ».
  maj: {
    verifier:    function () { return ipcRenderer.invoke('comproxi:maj-verifier'); },
    telecharger: function () { return ipcRenderer.invoke('comproxi:maj-telecharger'); },
    installer:   function () { return ipcRenderer.invoke('comproxi:maj-installer'); },
    surProgres:  function (fn) { ipcRenderer.on('comproxi:maj-progres', function (_e, p) { fn(p); }); }
  }

});
