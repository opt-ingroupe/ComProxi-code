// ============================================================
// ComProxi — Compteur de journée : processus principal Electron.
// Ouvre une fenêtre native affichant Compteur-Proxi.html.
// Fermer la fenêtre (croix) NE quitte PAS l'application : elle
// reste active dans la zone de notification (tray) et un clic sur
// son icône la rouvre. On quitte réellement via le menu du tray.
// Aucune connexion réseau ; les données (localStorage) restent
// dans le dossier utilisateur de l'application, sur ce poste.
// ============================================================
const { app, BrowserWindow, Menu, Tray, shell, nativeImage } = require('electron');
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
      minWidth: 900,
      minHeight: 620,
      backgroundColor: '#EEF2F8',
      title: 'ComProxi',
      autoHideMenuBar: true,          // pas de barre de menus visible
      icon: APP_ICON,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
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

  function createTray() {
    tray = new Tray(APP_ICON);
    tray.setToolTip('ComProxi — Compteur de journée');

    const menu = Menu.buildFromTemplate([
      { label: 'Ouvrir le compteur', click: showWindow },
      { type: 'separator' },
      { label: 'Quitter ComProxi', click: () => { isQuitting = true; app.quit(); } }
    ]);
    tray.setContextMenu(menu);

    // Clic simple (ou double) sur l'icône du tray : on rouvre la fenêtre.
    tray.on('click', showWindow);
    tray.on('double-click', showWindow);
  }

  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    createWindow();
    createTray();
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
