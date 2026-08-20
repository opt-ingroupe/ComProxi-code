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
      tray.setToolTip(
        'ComProxi — ' + pluriel(c.closures, 'clôture') + ' · ' +
        pluriel(c.proposals, 'proposition') + ' · ' +
        pluriel(c.sales, 'vente') + ' · ' + c.rate + '/h'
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
  const PANNEAU_H = 202;
  let montreA = 0;            // instant du dernier affichage, pour filtrer le blur
  let panneauOuvert = false;  // état voulu — la fenêtre, elle, reste toujours affichée


  function creerPanneau() {
    panneau = new BrowserWindow({
      width: PANNEAU_L,
      height: PANNEAU_H,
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
    const y = enBas ? icone.y - PANNEAU_H + 6 : icone.y + icone.height - 6;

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
    panneauOuvert = false;
    panneau.setOpacity(0);
    panneau.setIgnoreMouseEvents(true);
  }

  ipcMain.on('panneau:compter', (_e, quoi) => demander(quoi));
  ipcMain.on('panneau:ouvrir', () => { cacherPanneau(); showWindow(); });
  ipcMain.on('panneau:fermer', cacherPanneau);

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
        if (panneauOuvert) cacherPanneau();
        else montrerPanneau();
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
