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
les [Releases](../../releases/latest)** — prends le fichier `ComProxi.exe`.

Il n'y a **rien à installer** : tu double-cliques, l'application s'ouvre dans
sa propre fenêtre. Elle tient dans un seul fichier, que tu peux poser sur le
Bureau, dans un dossier ou sur une clé USB.

Le fichier `LISEZ-MOI.txt`, joint à chaque release, explique tout le reste :
l'avertissement Windows du premier lancement, la mise en veille dans la zone
de notification, les raccourcis clavier et la sauvegarde des données.

---

## Ce que fait l'application

- **L'avance et le retard en temps réel** — un anneau de progression et un
  indicateur de rythme, rafraîchis chaque seconde, sur un objectif de
  3,5 clôtures par heure. C'est le cœur de l'outil : pas le total brut, mais
  où on en est *maintenant* par rapport à la courbe attendue.
- **Le temps piloté à la main** — deux boutons, Démarrer et Pause. Le rythme
  se calcule sur le temps réellement travaillé, pas sur les heures de
  présence : pauses, réunions et interruptions ne comptent pas contre toi.
- **Deux compteurs pour le mobile** — propositions et ventes signées, avec le
  taux de conversion. Une vente compte aussi comme une proposition.
- **Un graphique heure par heure**, clôtures et propositions superposées.
- **De quoi tenir dans la durée** — des badges à décrocher chaque jour et
  chaque mois, en trois niveaux de difficulté, des records personnels et une
  série de jours réussis qu'on essaie de ne pas casser. C'est assumé : un
  compteur austère est abandonné au bout de trois jours.
- **La mémoire des journées passées** — historique, journal détaillé,
  sauvegarde complète, export vers Excel, et un résumé prêt à coller dans
  Teams.
- **Des raccourcis clavier** pour compter sans quitter ses dossiers des yeux :
  `C` clôture · `P` proposition · `V` vente · `A` annuler ·
  `Espace` démarrer/pause.

## Tes données ne sortent jamais de ta machine

**Aucun appel réseau n'existe dans le code.** Pas de compte, pas de serveur,
pas de base partagée, aucune donnée client enregistrée — uniquement tes
compteurs, écrits dans ton profil Windows (`%APPDATA%\ComProxi`).

C'est un choix de conception, pas un oubli : l'outil est personnel, et ses
chiffres n'ont à remonter à personne. C'est aussi ce qui le rend utilisable
sur un poste d'entreprise verrouillé — rien à installer, rien à autoriser.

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
| `package.json` | l'empaquetage (electron-builder, cible « portable ») |
| `build/icon.ico` | l'icône |

```bash
npm install     # une fois
npm start       # lancer en développement
npm run dist    # fabriquer dist/ComProxi.exe
```

La fenêtre tourne en isolation complète (`contextIsolation`, sans
`nodeIntegration`, sans script de préchargement) : la page ne peut rien faire
sur la machine hors de sa propre fenêtre.

> **Note** — ce dépôt est une **copie publiée**, recopiée automatiquement
> depuis un dépôt de travail à chaque nouvelle version. Toute modification
> faite directement ici serait écrasée à la publication suivante.

## Licence

Aucune licence n'est accordée : tous droits réservés. L'application est
librement téléchargeable et utilisable, mais le code n'est pas réutilisable
sans accord.
