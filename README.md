# ComProxi

**Un compteur de journée qui dit, à tout instant, si on est en avance ou en retard.**

ComProxi est une petite application Windows qui compte les dossiers clôturés
et les propositions mobiles de la journée, et qui affiche **en direct**
l'avance ou le retard sur le rythme attendu.

Sans outil, on ne sait qu'en fin de journée si on a tenu le rythme — trop
tard pour rattraper. Avec, on le sait à 11 h.

---

## ⬇️ Pour l'utiliser : va dans les Releases

> ### **[Télécharger la dernière version →](../../releases/latest)**

**Ce dépôt-ci contient le code source. L'application à télécharger est dans
les [Releases](../../releases/latest)** — prends le fichier
`ComProxi-Installeur.exe`.

Double-clique : **l'installation se fait toute seule**, sans rien demander, et
l'application s'ouvre à la fin. Un raccourci est posé sur le Bureau et dans le
menu Démarrer.

Elle s'installe **pour toi seul**, dans ton propre profil : **aucun droit
administrateur n'est nécessaire**, même sur un poste verrouillé. Pour la
retirer un jour : Paramètres Windows → Applications → ComProxi →
Désinstaller. **Tes chiffres ne sont pas supprimés** — ils vivent ailleurs.

*Jusqu'à la version 1.7.0, l'application était un simple fichier « portable »
qu'on lançait sans installer. Elle ne l'est plus, et pour une bonne raison :
ce fichier redéployait 268 Mo dans un dossier temporaire **à chaque
lancement** — 12 secondes d'attente à chaque démarrage, et rien n'était jamais
nettoyé derrière. L'installeur démarre en moins d'une seconde et ne laisse
rien traîner.*

Le fichier `LISEZ-MOI.txt`, joint à chaque release, explique tout le reste :
l'avertissement Windows du premier lancement, la mise en veille dans la zone
de notification, les raccourcis clavier et la sauvegarde des données.

---

## Ce que fait l'application

- **L'avance et le retard en temps réel** — un anneau de progression et un
  indicateur de rythme, rafraîchis chaque seconde, sur un objectif de
  3,5 clôtures par heure. C'est le cœur de l'outil : pas le total brut, mais
  où on en est *maintenant* par rapport à la courbe attendue.
- **Le temps piloté à la main** — trois boutons selon l'état : Démarrer,
  Pause, Reprendre. Les pauses ne sont **jamais** comptées : ni les
  déjeuners, ni les réunions, ni les interruptions.
  En terminant sa journée, on choisit ce qu'elle compte : les heures
  réellement pointées, une **journée normale** de 7 heures, ou un nombre
  qu'on saisit soi-même. C'est là — et nulle part ailleurs — qu'on
  rattrape une pause oubliée ou une demi-heure restée en dehors.
- **Deux compteurs pour le mobile** — propositions et ventes signées, avec le
  taux de conversion. Une vente compte aussi comme une proposition — mais un
  abonné qui souscrit **plusieurs forfaits d'un coup** ne compte qu'**une**
  proposition, comme dans le logiciel officiel. Le taux de conversion compte
  donc des abonnés, pas des forfaits : il ne dépasse jamais 100 %.
- **Une vue du mois qui suit les jours réellement travaillés** — la cible
  en clôtures, propositions et ventes **grandit à mesure qu'on travaille**,
  au lieu d'être posée d'avance sur le calendrier. L'application ne peut
  savoir ni les congés, ni les rotations, ni un jour non travaillé : elle
  ne suppose donc plus rien, elle constate. Les objectifs se règlent en
  taux horaires — CPH, PPH et **VPH**.
- **Un graphique heure par heure**, clôtures et propositions superposées.
- **De quoi tenir dans la durée** — des badges à décrocher chaque jour et
  chaque mois, en trois niveaux de difficulté, des records personnels et une
  série de jours réussis qu'on essaie de ne pas casser. C'est assumé : un
  compteur austère est abandonné au bout de trois jours.
- **La mémoire des journées passées** — historique, journal détaillé,
  sauvegarde complète, export vers Excel, et un résumé prêt à coller dans
  Teams.
- **Des raccourcis clavier** pour compter sans quitter ses dossiers des yeux :
  `C` clôture · `P` proposition · `V` vente · `F` un forfait de plus au
  même abonné · `A` annuler · `Espace` démarrer / reprendre / pause.

## Tes données ne sortent jamais de ta machine

**Aucun appel réseau n'existe dans le code.** Pas de compte, pas de serveur,
pas de base partagée, aucune donnée client enregistrée — uniquement tes
compteurs, écrits dans ton profil Windows (`%APPDATA%\ComProxi`).

C'est un choix de conception, pas un oubli : l'outil est personnel, et ses
chiffres n'ont à remonter à personne. C'est aussi ce qui le rend utilisable
sur un poste d'entreprise verrouillé : aucun droit administrateur pour
l'installer, et rien à autoriser sur le réseau.

Pense simplement à exporter une sauvegarde de temps en temps, depuis
l'onglet « Partage & sauvegarde ».

## L'exécutable n'est pas signé

Windows affichera donc un avertissement « éditeur inconnu » au premier
lancement. C'est un choix assumé : la signature d'un programme coûte un
certificat payant, disproportionné pour un outil de ce genre. La marche à
suivre est expliquée dans le `LISEZ-MOI.txt`.

---

## Pour les curieux : comment c'est bâti

Une application [Electron](https://www.electronjs.org/) volontairement
minuscule, sans aucune dépendance à l'exécution :

| Fichier | Rôle |
|---|---|
| `Compteur-Proxi.html` | **toute l'application** — présentation, écrans et calculs dans un seul fichier |
| `main.js` | l'enveloppe Windows : ouvre la fenêtre, gère la zone de notification |
| `panneau.html` | le petit panneau coloré de la zone de notification |
| `preload.js` · `preload-panneau.js` | les deux ponts entre l'enveloppe et les pages |
| `package.json` | l'empaquetage (electron-builder, cible « nsis » : un installeur) |
| `build/icon.ico` | l'icône de l'application |
| `build/installerIcon.ico` | celle de l'installeur, volontairement différente |
| `poser-icone-exe.ps1` | pose l'icône sur l'exécutable — voir plus bas |

```bash
npm install     # une fois
npm start       # lancer en développement
npm run dist    # fabriquer dist/ComProxi-Installeur.exe
```

La fenêtre tourne en isolation complète : `contextIsolation` activé,
`nodeIntegration` désactivé. La page et le panneau ne parlent à l'enveloppe
que par **deux ponts séparés**, qui n'exposent chacun qu'une liste de
fonctions nommées — aucun accès au système de fichiers, au réseau ni aux
commandes. La seule chose que le programme touche hors de sa propre fenêtre
est le réglage « lancer au démarrage de Windows », qui se lit et s'écrit par
un oui/non.

**Pourquoi la fabrication se fait en trois temps.** `signAndEditExecutable`
est à `false` : ce réglage contourne un plantage de fabrication, mais il
coupe aussi l'écriture de l'icône dans `ComProxi.exe`, qui gardait donc
l'icône par défaut d'Electron. `npm run dist` fabrique donc l'application,
pose l'icône avec `poser-icone-exe.ps1` — qui appelle les API de ressources
de Windows, sans outil externe ni droit administrateur —, puis emballe
l'installeur à partir du résultat.

> **Note** — ce dépôt est une **copie publiée**, recopiée automatiquement
> depuis un dépôt de travail à chaque nouvelle version. Toute modification
> faite directement ici serait écrasée à la publication suivante.

## Licence

Aucune licence n'est accordée : tous droits réservés. L'application est
librement téléchargeable et utilisable, mais le code n'est pas réutilisable
sans accord.
