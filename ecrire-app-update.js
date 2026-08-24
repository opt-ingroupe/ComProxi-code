/* ============================================================
   ComProxi — pose app-update.yml dans le paquet.

   POURQUOI CE FICHIER EXISTE, et pourquoi il n'est pas un bricolage.

   electron-updater a besoin, DANS le paquet, d'un fichier
   `resources/app-update.yml` qui lui dit où aller chercher les
   versions. En temps normal, electron-builder l'écrit tout seul.

   ⚠ Il ne le fait PAS ici, et la cause est notre fabrication en TROIS
   TEMPS, posée le 2026-08-24 pour l'icône :
     1. electron-builder --win --dir   → produit dist/win-unpacked
     2. poser-icone-exe.ps1            → écrit l'icône dans l'exécutable
     3. electron-builder --prepackaged  → fabrique l'installeur
   Au 3e temps, « prepackaged » veut dire « ce dossier est prêt, n'y
   touche plus » : electron-builder ne redescend donc jamais dans
   resources/ pour y déposer app-update.yml. Le fichier n'existe nulle
   part, et RIEN ne le signale — l'installeur se fabrique très bien,
   c'est seulement au clic sur « Vérifier » que l'utilisateur voit
   « impossible de joindre GitHub ».

   Mesuré le 2026-08-24 : après un `npm run dist` complet, `find dist
   -name app-update.yml` ne rendait rien.

   ⚠ UNE SEULE SOURCE : ce script ne réinvente pas la destination, il la
   LIT dans le "publish" du package.json. Écrire l'adresse ici en dur
   créerait deux vérités, et elles divergeraient au premier changement
   de dépôt.
   ============================================================ */
const fs = require('fs');
const path = require('path');

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
const pub = pkg.build && pkg.build.publish;

if (!pub || !pub.provider) {
  console.error('ERREUR : aucun "publish" dans package.json — app-update.yml serait faux.');
  process.exit(1);
}

const cible = path.join(__dirname, 'dist', 'win-unpacked', 'resources');
if (!fs.existsSync(cible)) {
  console.error('ERREUR : ' + cible + " n'existe pas — le paquet n'a pas été produit.");
  process.exit(1);
}

/* Le nom du dossier de cache doit rester STABLE d'une version à l'autre :
   c'est là que le téléchargement est repris s'il a été interrompu. */
const yml =
  'provider: ' + pub.provider + '\n' +
  'owner: ' + pub.owner + '\n' +
  'repo: ' + pub.repo + '\n' +
  'updaterCacheDirName: comproxi-updater\n';

const fichier = path.join(cible, 'app-update.yml');
fs.writeFileSync(fichier, yml, 'utf8');

/* On relit ce qu'on vient d'écrire plutôt que de le supposer : c'est la
   règle du projet, et elle a déjà servi pour le démarrage Windows. */
const relu = fs.readFileSync(fichier, 'utf8');
if (relu !== yml) {
  console.error('ERREUR : app-update.yml relu ne correspond pas à ce qui a été écrit.');
  process.exit(1);
}
console.log('app-update.yml pose : ' + pub.provider + ' ' + pub.owner + '/' + pub.repo);
