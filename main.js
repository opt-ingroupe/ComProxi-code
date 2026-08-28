// ============================================================
// ComProxi — Compteur de journée : processus principal Electron.
// Ouvre une fenêtre native affichant Compteur-Proxi.html.
// Fermer la fenêtre (croix) NE quitte PAS l'application : elle
// reste active dans la zone de notification (tray) et un clic sur
// son icône la rouvre. On quitte réellement via le menu du tray.
// Aucune connexion réseau ; les données (localStorage) restent
// dans le dossier utilisateur de l'application, sur ce poste.
// ============================================================
const { app, BrowserWindow, Menu, Tray, shell, nativeImage, ipcMain, screen } = require('electron');
const path = require('path');

// Identité d'application Windows : nécessaire pour que la barre des tâches
// regroupe correctement l'app sous sa propre icône et autorise l'épinglage.
app.setAppUserModelId('fr.comproxi.app');

// Icône embarquée (multi-résolutions 16→256 px), utilisée pour la fenêtre,
// la barre des tâches, le tray et le basculeur Alt+Tab.
const APP_ICON = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.ico'));

// Une seule instance : un second lancement ramène/réaffiche la fenêtre existante.
// Windows nous lance avec cet argument quand ComProxi est réglé pour
// démarrer tout seul : la fenêtre reste alors fermée et seule l'icône de
// la zone de notification apparaît. Lancé à la main, rien ne change.
const demarrageDiscret = process.argv.includes('--discret');

// Le vrai fichier ComProxi.exe, et non la copie déballée dans le dossier
// temporaire au lancement — c'est CE chemin qu'on inscrit dans Windows.
// Sans ça, l'entrée pointerait vers un dossier disparu au redémarrage.
function cheminExecutable() {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  let win = null;
  let tray = null;
  let panneau = null;         // la petite fenêtre colorée du tray
  let isQuitting = false;     // passe à true uniquement quand on veut vraiment quitter
  let trayHintShown = false;  // pour n'expliquer la mise en veille qu'une fois

  function showWindow() {
    if (!win) { createWindow(); return; }
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  function createWindow() {
    win = new BrowserWindow({
      width: 1280,
      height: 840,
      // Minimum abaissé le 2026-08-20 : à 900 px, la fenêtre ne pouvait
      // pas descendre sous la moitié d'un écran large. La page, elle,
      // sait déjà se replier — son basculement en colonne unique est
      // prévu à 880 px et ne pouvait donc jamais se déclencher.
      // Mesuré : rien ne déborde et aucun texte n'est tronqué jusqu'à
      // 330 px, sur les cinq onglets. 360 garde une marge de sécurité.
      minWidth: 360,
      minHeight: 420,
      backgroundColor: '#EEF2F8',
      title: 'ComProxi',
      autoHideMenuBar: true,          // pas de barre de menus visible
      // Démarrage automatique : la fenêtre est créée mais pas montrée. Elle
      // charge quand même la page, donc le tray affiche les bons chiffres
      // dès le premier clic, sans temps de chargement.
      show: !demarrageDiscret,
      icon: APP_ICON,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
        // Le pont vers le tray. Il n'ouvre que deux fonctions nommées,
        // pas l'accès au système : voir l'en-tête de preload.js.
        preload: path.join(__dirname, 'preload.js')
      }
    });

    Menu.setApplicationMenu(null);    // application sobre, sans menu
    win.loadFile(path.join(__dirname, 'Compteur-Proxi.html'));

    // Un éventuel lien externe s'ouvre dans le navigateur du système, pas dans l'app.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });

    // Clic sur la croix : on masque la fenêtre au lieu de quitter.
    // L'app continue de compter le temps et reste accessible via le tray.
    win.on('close', (e) => {
      if (!isQuitting) {
        e.preventDefault();
        win.hide();
        if (!trayHintShown && tray) {
          trayHintShown = true;
          try {
            tray.displayBalloon({
              icon: APP_ICON,
              title: 'ComProxi tourne toujours',
              content: 'Le compteur reste actif ici, en bas à droite. Clique sur l’icône pour rouvrir la fenêtre.'
            });
          } catch (err) { /* displayBalloon indisponible : sans conséquence */ }
        }
      }
    });
  }

  // Derniers chiffres publiés par la page. Sert au menu du tray et à
  // l'infobulle. Reste à null tant que la page n'a rien envoyé — au
  // tout premier lancement, ou si le pont est absent du paquet.
  let chiffres = null;
  let attenteDoubleClic = null;  // minuteur qui distingue clic simple et double

  // « 1 clôture » et non « 1 clôtures » : le menu est lu cent fois par jour.
  const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

  ipcMain.on('comproxi:chiffres', (_e, c) => {
    chiffres = c;
    if (tray) {
      // L'infobulle survit à un survol d'une seconde : elle porte les trois
      // taux du jour et les ventes du mois, rien de plus.
      // ⚠ « moisCph » n'est plus envoyé depuis le 2026-08-21 — ne pas le
      //   remettre ici en croyant réparer un oubli : il a été retiré exprès.
      tray.setToolTip(
        'ComProxi — ' + pluriel(c.closures, 'clôture') + ' · ' +
        pluriel(c.proposals, 'proposition') + ' · ' +
        pluriel(c.sales, 'vente') +
        '  |  CPH ' + c.cph + ' · PPH ' + c.pph + ' · VPH ' + c.vph +
        (c.moisVentes !== undefined ? '  |  Ce mois : ' + c.moisVentes + '/' + c.moisCible + ' ventes' : '')
      );
    }
    // Le panneau, s'il est ouvert, se met à jour en direct : compter
    // depuis le panneau doit faire bouger ses chiffres sous les yeux.
    if (panneau && !panneau.isDestroyed()) panneau.webContents.send('panneau:chiffres', c);
  });

  // ---- le panneau du tray -------------------------------------------
  // Fenêtre sans cadre et transparente : c'est ce qui permet des coins
  // arrondis et une ombre portée, impossibles dans un menu Windows.
  const PANNEAU_L = 320;
  // Hauteur de DÉPART seulement : le panneau mesure son contenu au
  // chargement et nous renvoie sa vraie hauteur (canal panneau:hauteur).
  // Un chiffre figé ici finit toujours par couper le bas du panneau le
  // jour où on lui ajoute une ligne — c'est arrivé le 2026-08-20.
  let panneauH = 202;
  let montreA = 0;            // instant du dernier affichage, pour filtrer le blur
  let panneauOuvert = false;  // état voulu — la fenêtre, elle, reste toujours affichée
  let fermeA = 0;             // quand le panneau s'est refermé tout seul (voir tray.on('click'))


  function creerPanneau() {
    panneau = new BrowserWindow({
      width: PANNEAU_L,
      height: panneauH,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,      // il n'a rien à faire dans la barre des tâches
      alwaysOnTop: true,
      // Transparence déclarée explicitement. Sans elle, Windows peint un
      // fond opaque sur la première image, ce qui se voit comme un flash
      // au moment où le panneau surgit.
      backgroundColor: '#00000000',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload-panneau.js')
      }
    });

    panneau.loadFile(path.join(__dirname, 'panneau.html'));

    // ⚠ CŒUR DE LA CORRECTION DU CLIGNOTEMENT (2026-08-20)
    // Cette fenêtre est affichée UNE FOIS, au démarrage, et ne l'est
    // plus jamais ensuite : on la rend invisible en jouant sur son
    // opacité, jamais en la masquant.
    //
    // Pourquoi : masquer une fenêtre transparente fait jeter à Windows
    // l'image qu'il en avait composée. Au réaffichage il doit tout
    // repeindre, et cela se voit — le panneau paraissait s'ouvrir, se
    // refermer et se rouvrir. Mesuré par la trace : un seul show et un
    // seul hide, donc le défaut n'était pas dans l'enchaînement des
    // fenêtres mais bien dans leur peinture.
    //
    // showInactive() plutôt que show() : la fenêtre se met en place sans
    // voler le focus à ce que Clément est en train de faire.
    panneau.once('ready-to-show', () => {
      panneau.setOpacity(0);
      panneau.setIgnoreMouseEvents(true);   // invisible ET transparente aux clics
      panneau.showInactive();
    });

    // Il se referme dès qu'on clique ailleurs, comme tout panneau surgissant.
    // Le filtre des 250 ms évite qu'un blur transitoire, juste après
    // l'ouverture, ne le referme aussitôt.
    panneau.on('blur', () => {
      if (!panneau || panneau.isDestroyed() || !panneauOuvert) return;
      if (Date.now() - montreA < 250) return;
      cacherPanneau();
    });
  }

  // Placé juste au-dessus de l'icône, sans jamais sortir de l'écran :
  // la barre des tâches peut être en haut, à gauche ou à droite.
  function placerPanneau() {
    const icone = tray.getBounds();
    const ecran = screen.getDisplayMatching(icone).workArea;

    let x = Math.round(icone.x + icone.width / 2 - PANNEAU_L / 2);
    x = Math.max(ecran.x + 4, Math.min(x, ecran.x + ecran.width - PANNEAU_L - 4));

    // Au-dessus de l'icône si elle est en bas de l'écran, en dessous sinon.
    const enBas = icone.y > ecran.y + ecran.height / 2;
    const y = enBas ? icone.y - panneauH + 6 : icone.y + icone.height - 6;

    panneau.setPosition(x, Math.max(ecran.y + 4, y));
  }

  // Rendre visible = remonter l'opacité. La fenêtre, elle, était déjà là.
  function montrerPanneau() {
    if (!panneau || panneau.isDestroyed()) creerPanneau();
    // Positionner pendant qu'elle est encore invisible : sinon on la
    // verrait sauter d'un endroit à l'autre.
    placerPanneau();
    if (chiffres) panneau.webContents.send('panneau:chiffres', chiffres);
    montreA = Date.now();
    fermeA = 0;               // rouvert : la garde du clic n'a plus lieu d'être
    panneauOuvert = true;
    panneau.setIgnoreMouseEvents(false);
    panneau.setOpacity(1);
    panneau.focus();          // indispensable : sans focus, pas de blur, donc
                              // le panneau ne se refermerait jamais tout seul.
  }

  // Refermer = redescendre l'opacité et laisser passer les clics.
  // On ne masque PAS : c'est ce qui provoquait le clignotement.
  function cacherPanneau() {
    if (!panneau || panneau.isDestroyed()) return;
    fermeA = Date.now();      // lu par le clic sur l'icône, qui arrive juste après
    panneauOuvert = false;
    panneau.setOpacity(0);
    panneau.setIgnoreMouseEvents(true);
  }

  ipcMain.on('panneau:compter', (_e, quoi) => demander(quoi));
  // La page pilote le temps depuis le panneau : démarrer, pause, terminer.
  ipcMain.on('panneau:piloter', (_e, quoi) => demander(quoi));
  // Annuler dans sa catégorie. Le préfixe « undo- » est ajouté ICI, une
  // seule fois : le panneau dit ce qu'il vise ('closure'), la page reçoit
  // ce qu'elle doit faire ('undo-closure'). Sans lui, une annulation et un
  // comptage arriveraient sous le même nom et se confondraient.
  ipcMain.on('panneau:annuler', (_e, quoi) => demander('undo-' + quoi));
  // La page réclame la fenêtre pour poser une question à l'utilisateur.
  ipcMain.on('comproxi:montrer', () => { cacherPanneau(); showWindow(); });

  // ---- Lancement au démarrage de Windows -------------------------------
  // Seule fonction de ce programme qui touche à Windows au-delà de sa propre
  // fenêtre. Elle est NOMMÉE et fait UNE chose : poser ou retirer l'entrée de
  // démarrage. Ce n'est pas un accès générique au système, et il ne faut pas
  // qu'elle en devienne un.
  function optionsDemarrage() {
    return { path: cheminExecutable(), args: ['--discret'] };
  }

  // ⚠ POURQUOI ON NE SE CONTENTE PAS D'ELECTRON — corrigé le 2026-08-27.
  // Electron répond « cochée » en comparant le chemin inscrit dans Windows
  // AU CARACTÈRE PRÈS avec le sien. Or chaque mise à jour EFFACE le dossier
  // de l'application (`RMDir /r $INSTDIR`, dans le désinstalleur) puis le
  // recrée : rien ne garantit qu'il soit réécrit avec la même casse.
  // Une majuscule de différence, et la case repassait en gris ALORS QUE
  // L'ENTRÉE ÉTAIT TOUJOURS LÀ et fonctionnait. Constaté par Clément sur
  // tous les postes après la 1.11.0.
  // ⚠ Ce qui NE change PAS : le réglage vit dans Windows et NULLE PART
  // ailleurs. On ne mémorise rien de notre côté — on lit mieux, c'est tout.
  const CLE_RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
  const NOM_RUN = 'fr.comproxi.app';   // le nom sous lequel Electron range l'entrée

  // La valeur telle que Windows la contient, ou null si elle est absente.
  // On lit en latin1 : le chemin peut contenir un prénom accentué, et on ne
  // cherche de toute façon qu'à savoir si la valeur EXISTE.
  function valeurDemarrageBrute() {
    try {
      const sortie = require('child_process').execFileSync(
        'reg', ['query', CLE_RUN, '/v', NOM_RUN],
        { windowsHide: true, timeout: 4000, encoding: 'latin1' });
      const m = String(sortie).match(/REG_[A-Z_]+\s+(.+)/);
      return m ? m[1].trim() : null;
    } catch (e) {
      return null;   // la commande échoue quand la valeur n'existe pas
    }
  }

  // Trois réponses, et pas deux : « exact » (Electron reconnaît le chemin),
  // « autre » (l'entrée est là mais écrite autrement — typiquement après une
  // mise à jour), « absent » (il n'y a rien). NE RÉPARE RIEN : c'est une
  // lecture pure, sans quoi éteindre l'interrupteur le rallumerait aussitôt.
  function demarrageInscrit() {
    try {
      if (app.getLoginItemSettings(optionsDemarrage()).openAtLogin) return 'exact';
    } catch (e) { /* on retombe sur la lecture brute */ }
    return valeurDemarrageBrute() ? 'autre' : 'absent';
  }

  ipcMain.handle('comproxi:demarrage-lire', () => {
    try {
      const etat = demarrageInscrit();
      let repare = false;
      // L'entrée existe mais ne s'écrit plus comme notre chemin du jour :
      // on la remet d'aplomb. Le démarrage marchait déjà ; ce qu'on répare,
      // c'est qu'il continue de marcher et que la case cesse de mentir.
      if (etat === 'autre') {
        try {
          app.setLoginItemSettings(Object.assign({ openAtLogin: true }, optionsDemarrage()));
          repare = true;
        } catch (e) { /* tant pis : on répond quand même « actif », ce qui est vrai */ }
      }
      return { ok: true, actif: etat !== 'absent', repare, chemin: cheminExecutable() };
    } catch (e) {
      return { ok: false, erreur: String(e && e.message || e) };
    }
  });
  ipcMain.handle('comproxi:demarrage-regler', (_e, actif) => {
    try {
      app.setLoginItemSettings(Object.assign({ openAtLogin: !!actif }, optionsDemarrage()));
      // On relit plutôt que de faire confiance : c'est Windows qui décide,
      // et une stratégie d'entreprise peut refuser l'écriture en silence.
      // ⚠ La relecture est TOLÉRANTE elle aussi : sans ça, décocher aurait
      // paru échouer chaque fois que le chemin inscrit différait du nôtre.
      const relu = demarrageInscrit() !== 'absent';
      return { ok: relu === !!actif, actif: relu, chemin: cheminExecutable() };
    } catch (e) {
      return { ok: false, erreur: String(e && e.message || e) };
    }
  });
  // ==========================================================
  // LA MISE À JOUR — et elle ne part JAMAIS toute seule.
  //
  // ⚠ CECI EST LE PREMIER APPEL RÉSEAU DE COMPROXI, posé le 2026-08-24
  // sur décision explicite de Clément. Jusqu'ici l'application ne parlait
  // à personne : zéro fetch, zéro requête, mesuré. Ce n'est plus vrai,
  // et il faut pouvoir le dire honnêtement si l'informatique le demande.
  //
  // ⚠ CE BLOC DISAIT « AUCUNE vérification automatique. Pas au démarrage,
  // pas sur minuteur », et que cela permettait d'écrire « elle ne se
  // connecte que si vous le demandez ». CE N'EST PLUS VRAI depuis le
  // 2026-08-28 : la page interroge ce même canal AU DÉMARRAGE, au plus une
  // fois par jour, pour signaler qu'une version existe.
  // Verrou levé par Clément, et son motif d'origine est caduc : le bouton
  // seul avait été choisi pour RÉPONDRE à une inconnue — le réseau de
  // l'entreprise laisse-t-il passer GitHub ? —, constatée résolue le
  // 2026-08-27 depuis les postes des collègues.
  //
  // CE QUI ENCADRE CET APPEL, et qui ne doit pas être « simplifié » :
  //   1. On PRÉVIENT, on n'installe pas. La vérification du démarrage ne
  //      fait qu'AFFICHER un bandeau ; le téléchargement puis
  //      l'installation restent deux clics volontaires dans les Réglages.
  //      ⚠ Et son échec est MUET côté page : un poste sans réseau ne voit
  //      rien du tout. Ne jamais transformer ça en message d'erreur.
  //   2. autoDownload = false : savoir qu'une version existe ne la
  //      télécharge pas. Le téléchargement est un second clic.
  //   3. AUCUNE donnée ne sort. On demande « quelle est la dernière
  //      version ? », rien d'autre. Le verrou du projet — les chiffres
  //      ne quittent pas la machine — reste entier.
  //
  // ⚠ En développement (npm start), electron-updater n'a pas de quoi
  // travailler et lèverait une erreur. On répond alors sans appeler.
  let updater = null;
  function chargerUpdater() {
    if (updater) return updater;
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;            // savoir n'est pas installer
    autoUpdater.autoInstallOnAppQuit = false;    // rien ne s'installe dans le dos
    autoUpdater.on('download-progress', (p) => {
      if (win && !win.isDestroyed()) win.webContents.send('comproxi:maj-progres', Math.round(p.percent));
    });
    updater = autoUpdater;
    return updater;
  }

  ipcMain.handle('comproxi:maj-verifier', async () => {
    if (!app.isPackaged) {
      return { ok: false, raison: 'dev', message: "La vérification ne fonctionne que dans l'application installée." };
    }
    try {
      const r = await chargerUpdater().checkForUpdates();
      const dispo = r && r.updateInfo && r.updateInfo.version;
      if (!dispo) return { ok: true, aJour: true, version: app.getVersion() };
      // On compare franchement plutôt que de croire l'outil sur parole :
      // une release rejouée peut annoncer la version déjà installée.
      const aJour = dispo === app.getVersion();
      return { ok: true, aJour: aJour, version: app.getVersion(), disponible: dispo };
    } catch (e) {
      // ⚠ On CLASSE l'échec au lieu de tout appeler « réseau ».
      // Mesuré le 2026-08-24 : quand la release existe mais ne porte pas
      // latest.yml, GitHub répond — un 404 en 1,6 s, en-têtes à l'appui.
      // Dire « le réseau bloque » serait alors FAUX, et enverrait
      // l'utilisateur se plaindre à son informatique pour rien.
      const txt = String((e && e.message) || e);
      const raison = /latest\.yml/i.test(txt) ? 'release' : 'reseau';
      return { ok: false, raison: raison, message: txt.split('\n')[0] };
    }
  });

  ipcMain.handle('comproxi:maj-telecharger', async () => {
    if (!app.isPackaged) return { ok: false, raison: 'dev' };
    try {
      await chargerUpdater().downloadUpdate();
      return { ok: true };
    } catch (e) {
      return { ok: false, raison: 'reseau', message: String((e && e.message) || e) };
    }
  });

  // Installer QUITTE l'application et relance l'installeur. On force
  // isQuitting : sans lui, le tray reprendrait la fenêtre au vol et
  // l'installeur trouverait l'exécutable verrouillé — le piège déjà
  // payé le 2026-08-21 sur la fabrication.
  ipcMain.handle('comproxi:maj-installer', () => {
    if (!app.isPackaged) return { ok: false, raison: 'dev' };
    isQuitting = true;
    setImmediate(() => chargerUpdater().quitAndInstall(false, true));
    return { ok: true };
  });

  ipcMain.on('panneau:ouvrir', () => { cacherPanneau(); showWindow(); });
  ipcMain.on('panneau:fermer', cacherPanneau);

  // Le panneau annonce la hauteur qu'il lui faut. Bornes larges mais
  // présentes : une valeur folle venue d'un défaut de mise en page ne doit
  // pas produire une fenêtre de 4 000 px.
  ipcMain.on('panneau:hauteur', (_e, h) => {
    h = Math.max(120, Math.min(600, Math.round(h || 0)));
    if (!panneau || panneau.isDestroyed() || !h || h === panneauH) return;
    panneauH = h;
    const b = panneau.getBounds();
    panneau.setBounds({ x: b.x, y: b.y, width: PANNEAU_L, height: panneauH });
    // La position se calcule à partir de la hauteur : la refaire, sinon le
    // panneau resterait accroché au haut de son ancien cadre.
    if (tray) placerPanneau();
  });

  // Demande une action à la page. Elle seule décide de l'exécuter :
  // elle refuse tant qu'une fenêtre bloquante attend une réponse,
  // parce que celle-ci conditionne le calcul du temps travaillé.
  function demander(quoi) {
    if (win && !win.isDestroyed()) win.webContents.send('comproxi:action', quoi);
  }

  // Les menus se construisent AU MOMENT du clic, pour porter les chiffres
  // du moment. Les reconstruire à chaque message serait inutile.

  // Clic droit : ce qui touche à l'application elle-même.
  // ⚠ « Quitter ComProxi » ne vit plus QUE là : c'est désormais le seul
  //   chemin pour sortir de l'application. Ne pas le retirer d'ici.
  function menuApplication() {
    return Menu.buildFromTemplate([
      { label: 'Ouvrir le compteur', click: showWindow },
      { label: 'Quitter ComProxi', click: () => { isQuitting = true; app.quit(); } }
    ]);
  }

  function createTray() {
    tray = new Tray(APP_ICON);
    tray.setToolTip('ComProxi — Compteur de journée');

    // Trois gestes, trois réponses (choix de Clément, 2026-08-20) :
    //   clic gauche  → la position du jour + de quoi compter
    //   double-clic  → la fenêtre, directement
    //   clic droit   → ouvrir / quitter
    //
    // ⚠ Windows émet TOUJOURS un clic simple avant un double-clic. Sans
    //   précaution, un double-clic ouvrirait donc le menu PUIS la fenêtre.
    //   On retarde l'affichage du menu le temps de voir venir un second
    //   clic. 300 ms : au-dessus d'un double-clic ordinaire (~200 ms),
    //   assez court pour que le menu paraisse immédiat. Si un double-clic
    //   lent ouvrait quand même le menu, augmenter cette valeur.
    tray.on('click', () => {
      if (attenteDoubleClic) return;          // un double-clic est en cours
      attenteDoubleClic = setTimeout(() => {
        attenteDoubleClic = null;
        // Un second clic sur l'icône alors que le panneau est ouvert
        // doit le refermer, et non le rouvrir au même endroit.
        // On se fie à panneauOuvert, pas à isVisible() : la fenêtre est
        // désormais TOUJOURS visible au sens de Windows, même invisible
        // à l'œil (voir la correction du clignotement).
        if (panneauOuvert) { cacherPanneau(); return; }
        /* ⚠ LA COURSE, trouvée le 2026-08-23 — sans cette garde, le test
           ci-dessus NE PEUT PAS fonctionner, quoi qu'on écrive.
           Cliquer sur l'icône fait perdre le focus au panneau : son 'blur'
           le referme AUSSITÔT, donc AVANT que ce clic-ci ne s'exécute — il
           est retardé de 300 ms pour laisser venir un éventuel double-clic.
           À cet instant panneauOuvert vaut déjà faux, et on le ROUVRAIT :
           d'où « un second clic le réouvre au lieu de le fermer ».
           On ignore donc un clic qui suit de trop près une fermeture
           automatique : c'est le même geste, pas un nouveau. */
        if (Date.now() - fermeA < 500) return;
        montrerPanneau();
      }, 300);
    });

    tray.on('double-click', () => {
      if (attenteDoubleClic) { clearTimeout(attenteDoubleClic); attenteDoubleClic = null; }
      cacherPanneau();
      showWindow();
    });

    tray.on('right-click', () => tray.popUpContextMenu(menuApplication()));
  }

  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    createWindow();
    createTray();
    creerPanneau();   // créé caché, pour qu'il surgisse sans temps de chargement
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(); else showWindow();
    });
  });

  // Avant une vraie sortie (menu Quitter, arrêt du système…), on autorise la fermeture.
  app.on('before-quit', () => { isQuitting = true; });

  // On NE quitte PAS quand la fenêtre est masquée : l'app vit dans le tray.
  // La sortie réelle se fait uniquement via « Quitter » (qui appelle app.quit()).
  app.on('window-all-closed', () => { /* rester actif dans le tray */ });
}
