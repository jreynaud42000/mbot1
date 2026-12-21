# Éditeur mBot1 (Technologie Services)

Éditeur de programmation par blocs, en français, pour le robot **mBot (v1) de Makeblock** (carte mCore, ATmega328P
compatible Arduino Uno). Même ergonomie que les éditeurs micro:bit (`easybloc_ts_mode_classe`) et mBot2
(`easybloc_ts_mbot2`) : bandeau orange, thèmes clair / sombre / contraste élevé / saisons, blocs de la couleur de la puce
de leur catégorie, titres de groupe avec trait de séparation, console, visite guidée.

La carte mCore ne fait pas tourner Python : les blocs sont traduits en **C++ Arduino** (bibliothèque MeMCore de
Makeblock). Il y a trois façons d'exécuter un programme :

| Bouton | Ce qui se passe | Besoin |
|---|---|---|
| **Lancer la simulation** | robot 2D sur une piste à l'échelle | rien |
| **Mode direct** | le programme tourne dans le navigateur et pilote le robot par le câble (comme le mode « en direct » de mBlock) | microprogramme du mode direct dans le robot |
| **Envoyer au robot** | compilation sur le poste (arduino-cli), puis téléversement : le robot fonctionne seul | serveur local + outils de compilation |

## Lancer

- Une seule fois : `installer_outils.bat` télécharge arduino-cli, le noyau Arduino AVR et la bibliothèque Makeblock
  (environ 130 Mo à télécharger, 450 Mo sur le disque) dans `outils/` (exclu de git, rien n'est installé ailleurs ; supprimer `outils/` désinstalle tout).
- Ensuite : double-cliquer sur `lancer_projet.bat` (ou `python app.py`) : l'éditeur s'ouvre sur http://localhost:8030.
- Pour relier le robot : **Chrome ou Edge** (Web Serial). Fermer mBlock et l'IDE Arduino avant.
- Aucune dépendance Python (bibliothèque standard) ; Blockly 13.5.1 est embarqué dans `lib/blockly` (aucun CDN), avec le champ couleur `@blockly/field-colour` 13.5.1 (`lib/blockly/field-colour.js`).

## Exécutable Windows (V1.0, nov. 2026)

`dist/Mbot1Easybloc_V1.0/Mbot1Easybloc_V1.0.exe` (PyInstaller, mode dossier comme l'éditeur micro:bit) : **rien à
installer**, ni Python ni outils. Distribuer le zip `dist/Mbot1Easybloc_V1.0.zip` (128 Mo, environ 430 Mo une fois décompressé)
et lancer l'exe depuis le dossier décompressé, jamais l'exe seul.

- Les **outils de compilation sont embarqués** (`_internal/outils` : arduino-cli, noyau Arduino AVR, bibliothèque
  Makeblock déjà corrigée par `installer_outils.py`) : « Envoyer au robot » et la réinstallation du microprogramme du
  mode direct fonctionnent hors ligne. Laissés de côté : les archives téléchargées, l'index des bibliothèques (57 Mo,
  inutile pour compiler) et `outils/arduino-cli.yaml`, qui contient les chemins absolus du poste d'installation.
- Au démarrage, l'exe écrit sa propre configuration arduino-cli dans `%LOCALAPPDATA%\EasyblocMbot1\arduino-cli.yaml`
  (chemins vers `_internal/outils`) ; la construction reste dans `%LOCALAPPDATA%\EasyblocMbot1\construction`.
  La première compilation sur un poste prend environ 30 s (noyau Arduino), les suivantes sont plus rapides.
- Port 8030, ou le suivant libre (jusqu'à 8039). `Mbot1Easybloc_V1.0.exe --sans-navigateur` n'ouvre pas le navigateur.
- Reconstruire : `installer_outils.bat` une fois (pour remplir `outils/`), puis `python -m PyInstaller --noconfirm app.spec`
  (recette `app.spec`, version Windows `version_info.txt`) ; `build/` et `dist/` sont exclus de git.
- Reconstruit le 13/12/2026 (toutes les évolutions jusqu'au commit c6ab8fc : pistes en dalles, relief, « Ma piste »,
  vue 3D, colonne harmonisée, envoi en un clic, bandeau bleu nuit…) : page et Three.js identiques aux sources ; vue 3D
  affichée par l'exe ; programme (322 lignes de `.hex`, 32 s pour la première
  compilation) et microprogramme du mode direct (1 703 lignes) compilés par l'exe avec ses outils embarqués ;
  zip de 128 Mo (4 886 fichiers).
- Vérifié le 19/11/2026 : contenu identique aux sources ; l'exe lancé sans navigateur sert la page et compile un programme
  (moteurs + ultrasons, `.hex` de 400 lignes) et le microprogramme du mode direct (1 703 lignes), avec les outils embarqués.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | page, styles (thèmes repris des éditeurs micro:bit), bandeau, panneaux, fenêtres |
| `blocs.js` | blocs mBot1, générateur C++ Arduino (MeMCore), générateur « SIMU » pour le simulateur et le mode direct |
| `exemples_aide.js` | un exemple par bloc (41 exemples, 55 blocs) pour « Aide sur ce bloc » : dessiné en blocs, code C++, bouton « Insérer l'exemple » (repris du mBot2) |
| `app.js` | espace Blockly, boîte à outils et couleurs, thèmes Blockly, code C++, fichiers `.ino`, exemples, aide, console |
| `simulateur.js` | robot 2D sur piste à l'échelle (200 × 150 cm), ultrasons, suiveur de ligne, LED, buzzer, bouton, télécommande |
| `blockly_fr.js` | messages de Blockly 13 que `msg/fr.js` laisse en anglais ou mal traduits (lecteurs d'écran, aide au clavier, sélecteur de couleur) ; repris de l'éditeur mBot2 |
| `ia_mbot1.js`, `ia.js`, `ia-immediat.js`, `ia-son-immediat.js` | IA : liaison mBot1 et fenêtre IA reprise du micro:bit (`lib/tm`, `lib/mediapipe`, `lib/zxing`) |
| `exercices.js`, `exercices_mbot1.js` | exercices pas à pas : moteur (repris du mBot2) et les 17 exercices du mBot1 |
| `scene.js` | extension « Scène » : scène à lutins comme Scratch (TS-Bot, 6 lutins, 5 arrière-plans), reprise de l'éditeur Maqueen |
| `vue3d.js` | vue 3D de la piste et du robot (Three.js 0.160.0 embarqué dans `lib/three`, licence MIT), reprise du mBot2 |
| `direct.js` | mode direct : même code que le simulateur, commandes envoyées au robot (protocole série Makeblock FF 55) |
| `televersement.js` | lecture du `.hex`, téléversement STK500 (Optiboot) par Web Serial, console du robot |
| `logo_ts_clair.png` | logo Technologie Services à texte blanc pour le bandeau bleu nuit (le contraste élevé garde `logo_ts.png` sur pastille blanche) |
| `mbot1.png` | photo du mBot1 vue de dessus, détourée (fond transparent) : robot du simulateur et panneau de la carte |
| `bandeau.js` | thème, contraste, saisons et décors, puces, recherche de blocs (repris de `easybloc_ts_mbot2`) |
| `tuto.js` | visite guidée (moteur repris de `easybloc_ts_mode_classe`, étapes mBot1) |
| `app.py`, `lancer_projet.bat` | serveur local sans cache ; compile les programmes (`POST /compiler`, `POST /microprogramme`) |
| `installer_outils.py`, `.bat` | installation des outils de compilation dans `outils/` |
| `copier_site_web.py` | recopie la page dans `site_web/` et vérifie que les copies sont identiques |
| `site_web/` | copie statique à héberger (GitHub Pages…) : **à régénérer après chaque modification** (`python copier_site_web.py`) |

Sur le site statique, il n'y a pas de serveur : blocs, simulateur, mode direct et « Enregistrer (.ino) » fonctionnent ;
« Envoyer au robot » explique qu'il faut le serveur local.

## Simulateur : pistes en dalles, relief et vue 3D (repris du mBot2, déc. 2026)

- **Puzzle concours (dalles 25 cm)** : d'après le pack concours robotique de Technologie Services (réf. 277697), 8 × 6
  dalles : boucle, zigzag, ligne discontinue, croisements en T et en X avec marques vertes, arrivée rouge, rampes, étages
  à 6 et 12 cm, bascule (revient à sa position après le passage du robot) et pont avec passage dessous. Hauteurs
  **estimées**, à mesurer sur le vrai pack (constantes en tête du bloc « Dalles » de `simulateur.js`).
- **Relief** : ralentissement en montée, chute signalée si le robot quitte un étage par le côté. Le mBot1 n'a pas de
  gyroscope : aucun bloc ne lit la pente. Ses 2 capteurs de ligne voient les marques vertes comme du sombre.
- **« Modifier la piste »** (« Ma piste ») : grille de 8 × 6, palette de 20 dalles ; poser, pivoter (clic droit sur une
  dalle posée), gomme, départ ici, piste vide, copie du concours. Gardée dans le navigateur et enregistrée avec le
  programme (`.ino`) quand c'est la piste choisie.
- **« Vue 3D »** (`vue3d.js`) : piste en relief, bascule, pont, obstacles, robot (photo, roues, 2 LED) ; caméra en orbite
  à la souris. Three.js n'est chargé qu'au premier clic.

## Mise à jour du simulateur (19/12/2026, reprise de l'éditeur Maqueen)

- **Piste façon vrai pack** (maquette C) : fond crème papier (#f2eee5), relief en gris plus marqués, joints des dalles
  en puzzle (deux tenons par bord, à côté de la ligne ; encoches sur le pourtour), dessinés en « darken » pour ne jamais
  couper la ligne. Vérifié : les capteurs de ligne ne prennent ni le fond, ni les joints, ni le relief pour la ligne.
- **Robot 3D fidèle à la notice mBot V1** (maquette B, déc. 2026) : châssis ouvert en aluminium bleu (flancs à « M »,
  oreilles percées, plaque avant au sourire), deux moteurs jaunes, capteur à ultrasons noir à deux yeux chromés,
  suiveur de ligne et mini-roulette dessous, boîtier de piles noir, quatre entretoises en laiton de 25 mm, boîtier
  mCore transparent (carte, ports RJ25 jaunes et bleus, photo de dessus sur le capot), roues à moyeux blancs percés
  (on les voit tourner), 2 LED qui brillent ; 9 cm de haut. Seul le dessin change : simulation, capteurs et collisions
  sont identiques. Matériaux physiques, reflets (environnement en dégradé), contre-jour bleuté.
- **Déplacement 3D lissé** : le robot dessiné rejoint la position calculée en ~0,1 s et ses roues tournent ; sans lissage
  si le système demande moins d'animations. La simulation et les capteurs ne changent pas. Vue 3D pilotable au clavier
  (flèches, + et -).
- **Sélecteur de piste lisible** : libellé « Piste », icône, texte 14 px, cadre orange, 44 px de haut.
- L'exe `dist/Mbot1Easybloc_V1.0` date du 13/12/2026 : il ne contient pas encore ces changements.

## Extension « Scène » : lutins comme Scratch (19/12/2026, reprise de l'éditeur Maqueen)

- **Activation** : Fichier > Extensions > « Scène à lutins (comme Scratch) ». Ajoute la catégorie « Scène » (23 blocs :
  mouvement, apparence, événements, capteurs de la scène) et les onglets « Piste du robot » / « Scène (lutins) » en haut
  de la simulation : la scène prend la place de la piste, la carte et la télécommande restent dessous. Choix gardé par le
  navigateur et dans le fichier enregistré (`extensions: ['scene']`) ; un programme ouvert avec des blocs « Scène »
  l'active. Désactivation refusée tant que le programme contient des blocs « Scène ».
- **Exécution** : `scene.js` (pilote `creerPilote`) tourne dans le simulateur ET en mode direct (la scène reste sur
  l'ordinateur pendant que le vrai robot roule). Le C++ envoyé au robot les ignore (commentaire « simulation seulement »).
- **Comme Scratch** : un tour de boucle qui change la scène dure au moins 1/30 s (« avancer de 4 pas » en boucle ≈ 120 px/s) ;
  « quand le lutin est cliqué » ou « quand la touche est pressée » lance le programme s'il est arrêté ; glisser un lutin
  change sa position de départ (gardée par le navigateur). Les programmes sans bloc « Scène » ne sont pas ralentis.
- Vérifié dans l'aperçu : TS-Bot rebondit (~115 px/s), arrière-plan, bulle, clic sur la Balle (programme lancé, costume
  changé), retour à la piste, désactivation. Non vérifié : mode direct avec la scène sur le vrai robot.

## Exercices pas à pas (19/12/2026, repris du mBot2 à la demande de l'utilisateur)

- **Entrée** : Fichier > Apprendre > « Exercices pas à pas ». Fenêtre de liste : prénom seul (RGPD), « Tout ouvrir
  (enseignant) », niveaux 5e / 4e / 3e, étoiles, cadenas (un exercice s'ouvre quand le précédent est réussi), progression,
  Effacer / Exporter (.json). Panneau « Mission » déplaçable : consigne, 3 indices, solution, Recommencer, Liste, Suivant.
  Étoiles : 3 sans aide, une de moins par indice ou mauvaise réponse, 1 si la solution a été vue. Progression gardée par
  le navigateur (`mbot1_exercices_v1`).
- **17 exercices** (projet d'aménagement des programmes de technologie du cycle 4, CSP juin 2025), mêmes thèmes que le
  mBot2, adaptés au mBot1 : virages réglés par la durée (pas d'encodeurs), départ par « attendre jusqu'à (bouton de la
  carte) » (pas d'événement bouton), plus petite mesure avec une variable (pas de listes), console au lieu de l'écran,
  télécommande au lieu du joystick (3.3), « Du bloc au C++ » (3.4), livreur qui s'arrête sur la ligne de la piste
  « Zone » (pas de capteur de couleur, 3.5).
- **Vérifications** : règles sur les blocs, question à choix, ou observation du simulateur (`Simulateur.etat()`, qui
  donne maintenant aussi `t`, le temps de simulation) : carré revenu au départ, ovale suivi 15 s, arrêt sur la ligne.
- Vérifié dans l'aperçu : les 17 exercices s'ouvrent sur leur piste ; pour les 14 à règle, blocs de départ refusés et
  solution acceptée ; 5.5, 4.4 et 3.5 validés en simulation avec la solution, refusés avec les blocs de départ (5.5, 4.4).

## IA : reconnaissance d'images, de gestes et de sons (20/12/2026, reprise d'EasyBloc micro:bit)

- **Fenêtre IA** (bouton « IA » de la barre, ou « Ouvrir la fenêtre IA » en haut de la catégorie IA) : la même que
  l'éditeur micro:bit. Apprentissage immédiat (objets ou images, signes de la main, positions des bras, sons ou mots),
  modèles Teachable Machine (case à cocher), QR codes et codes-barres, seuil de confiance, export / import `.ebia`
  (compatible micro:bit). Caméra et micro ne s'allument qu'après un clic. Moteurs copiés du micro:bit : `ia.js`,
  `ia-immediat.js`, `ia-son-immediat.js`, bibliothèques embarquées `lib/tm`, `lib/mediapipe`, `lib/zxing` (28 Mo, hors
  ligne). Seuls quelques textes changent (« robot », `.ino`).
- **9 blocs** (catégorie « IA », vert olive comme le micro:bit) : « lorsque l'IA [vision/son] reconnaît <classe> » et
  « lorsqu'un QR code est lu » (chapeaux, blocs placés dessous), « l'IA reconnaît … », « classe reconnue », « confiance »,
  « un QR code est lu », « texte du code lu », « allumer / éteindre la caméra », « … le micro ». Menu des classes : celles
  de la fenêtre IA, ou « ✎ autre nom… » ; accents et majuscules ignorés (`slugIA`).
- **Liaison** (`ia_mbot1.js`) : l'ordinateur reconnaît et envoie seulement « IA:<vision|son|qr>:<classe>:<confiance> »,
  deux fois par seconde ; un résultat de plus de 1,5 s est oublié.
  - simulation et mode direct : pilote `R.ia` (comme la scène), qui guette les changements toutes les 50 ms ;
  - robot programmé (« Envoyer au robot ») : bouton « Envoyer au robot » du pied de la fenêtre IA ; les lignes partent
    sur le câble USB tant que la console du robot est ouverte (`window.ecrireSerie`, `televersement.js`). Le C++ les lit
    dans `_ia_traiter()` (tâche de fond de `_loop()`), les chapeaux deviennent des fonctions `_ia_…` appelées au
    changement de classe (`_ia_evenement`). Les blocs caméra / micro écrivent « #IA|camera|1 », lu et masqué par la console.
- **Enregistrement** : le résumé chiffré des exemples (jamais d'image ni de son) est rangé dans le `.ino` avec les blocs
  (champ `ia`) et relu à l'ouverture.
- Vérifié dans l'aperçu : fenêtre, aide, Échap (aide puis fenêtre), catégorie ; programme de test en simulation (robot
  arrêté puis à 50 % sur « avance », LED rouges sur le son « stop », QR code avec « : » affiché) ; C++ compilé par le
  serveur local (7 846 octets, 24 % ; RAM 896 octets, 43 %). **Non vérifié** : caméra et micro réels, mode direct et
  robot programmé sur un vrai mBot1.

## Passage à Blockly 13.5.1 (20/12/2026, depuis 10.4.3)

Paquets npm officiels `blockly` et `@blockly/field-colour` 13.5.1 (empreintes sha512 vérifiées), mêmes fichiers à
charger directement qu'avant. Adaptations :
- **Champ couleur** (bloc « allumer … en <couleur> ») : sorti de Blockly en v11, il vient du plugin officiel, enregistré
  en tête de `blocs.js` (`registerFieldColour`).
- **Rendu des blocs** : Blockly 13 passe par défaut au rendu « thrasos » ; `renderer: 'geras'` (les 2 `Blockly.inject`
  d'`app.js`) garde l'aspect d'avant (tailles des blocs identiques à 1-4 px près).
- **API retirées** : `setEnabled()` → `setDisabledReason()` (raison `EB_HORS_PROGRAMME` pour les blocs hors du
  programme) ; `ws.getAllVariables()` → `ws.getVariableMap().getAllVariables()` ; `getVars()` des fonctions →
  `arguments_` (sans ce changement, les paramètres des fonctions disparaissaient du C++) ; recherche de blocs : les
  catégories Variables et Fonctions sont décrites en JSON (plus de `blockxml`).
- **Classes CSS renommées** (v12) dans `index.html`, `bandeau.js`, `tuto.js`, `app.js` : `blocklyToolboxDiv` →
  `blocklyToolbox`, `blocklyToolboxCategory` (conteneur) → `blocklyToolboxCategoryContainer`, `blocklyTreeRow` →
  `blocklyToolboxCategory`, `blocklyTreeLabel` → `blocklyToolboxCategoryLabel`, `blocklyTreeSelected` →
  `blocklyToolboxSelected`, `blocklyTreeIcon…` → `blocklyToolboxCategoryIcon…`, `blocklyToolboxContents` →
  `blocklyToolboxCategoryGroup`.
- **Navigation au clavier** (nouvelle en v13) : Blockly reprenait le focus de la zone « Rechercher un bloc », placée dans
  la boîte à outils ; la zone garde maintenant son focus et ses touches (`bandeau.js`).
- Vérifié dans l'aperçu, comparé à l'ancienne version ouverte côte à côte : C++ et code de simulation identiques pour les
  6 exemples ; boîte à outils, recherche (mêmes résultats), menu du clic droit, palette de couleurs (70 couleurs), menu
  des classes IA ; fonction avec paramètre compilée et simulée ; 14 exercices à règle (départ refusé, solution acceptée)
  et 5.5 validé en simulation ; aucune erreur dans la console. **Non vérifié** : les nouveaux raccourcis clavier de
  Blockly 13 face à ceux de l'éditeur, sur un vrai poste élève.
- **Messages de Blockly en français** (21/12/2026) : `blockly_fr.js`, repris de l'éditeur mBot2 (lui-même repris du
  Maqueen), chargé après `msg/fr.js`. Il corrige les messages restés en anglais ou mal traduits (« Blocks de l'espace de
  travail », sélecteur de couleur HSV) et harmonise les textes des éditeurs (boutons de zoom « Zoomer », « Dézoomer »,
  « Recentrer » ; annonces des lecteurs d'écran). Code généré inchangé.
- **Version de Blockly dans le menu Aide** (comme l'éditeur Maqueen) : « · Blockly 13.5.1 » après la version de
  l'éditeur. La dernière version publiée est lue sur le registre npm (au plus une fois par jour, à l'ouverture du menu
  Aide, gardée dans `easybloc.blocklyDerniere`) ; aucune donnée de l'élève n'est envoyée. Plus récente : rouge et
  « (x.y.z disponible) », pour tout le monde (pas de mode administrateur sur le mBot1). Hors ligne : gris, infobulle
  « Non vérifiée ». Vérifié : à jour (vraie réponse npm), en retard (13.6.0 simulé) en thèmes sombre et clair.

## Programme généré

```cpp
// Programme créé avec l'éditeur mBot1 (Technologie Services)
#include <Arduino.h>
#include <Wire.h>
#include <SoftwareSerial.h>
#include <MeMCore.h>

MeDCMotor motor_9(M1);   // moteur gauche, monté en miroir : son signe est inversé
MeDCMotor motor_10(M2);  // moteur droit
...
void setup() {
  for (int i = 0; i < 4; i++) {
    _roues(50, 50);
    _delay(1);
    _roues(0, 0);
    ...
```

- Seuls les blocs placés sous « quand le programme démarre » (qui devient `setup()`) ou dans une fonction s'exécutent ;
  un bloc posé seul est grisé. `loop()` ne fait que les tâches de fond (`_loop()` : lecture de la télécommande).
- Vitesses en % (-100 à 100), **positif = la roue fait avancer** ; 100 % = 255. Le moteur gauche (M1) étant monté en
  miroir, son signe est inversé (comme le code produit par mBlock : avancer = `motor_9.run(-v)`, `motor_10.run(v)`).
- `_delay()` remplace `delay()` pour que la télécommande reste lue pendant les attentes ; chaque boucle appelle `_loop()`.
- Variables : `float` (texte : `String` si on leur donne un texte) ; `7 / 2` donne bien 3,5.
- Pas d'encodeur sur le mBot1 : pas de bloc « avancer de … cm » ni « tourner de … ° » ; on règle vitesse et durée.
- Le mBot1 n'a pas d'événements simultanés comme le CyberPi : un seul chapeau, « quand le programme démarre ».
- « Enregistrer » produit un vrai fichier `.ino` ; les blocs y sont ajoutés en dernière ligne (commentaire
  `// blocs-mbot1:`) pour pouvoir le rouvrir dans l'éditeur. Le dernier programme est aussi gardé dans le navigateur.

## Envoi au robot (téléversement)

**En un clic** (maquette A choisie par l'utilisateur, nov. 2026) : « Envoyer au robot » choisit le port (fenêtre du navigateur au
tout premier envoi seulement : un port déjà autorisé est retrouvé par `navigator.serial.getPorts()`), compile puis écrit ;
le bouton se remplit (`--avance`) et affiche le pourcentage, puis « Envoyé ! ». Le port est choisi AVANT la compilation : le
navigateur n'ouvre sa fenêtre de choix que juste après un clic. En cas d'échec, la fenêtre d'envoi s'ouvre avec le message.
La flèche ▾ donne les options rares : changer de port, microprogramme du mode direct, fenêtre de dépannage, aide.

1. `app.py` écrit le code dans un croquis temporaire et lance
   `arduino-cli compile --fqbn arduino:avr:uno` (dossier de construction gardé dans `%LOCALAPPDATA%\EasyblocMbot1\construction`, hors de OneDrive : dans un dossier
   synchronisé, arduino-cli s'arrêtait sans rien produire ni message ;
   environ 8 s par compilation). Les erreurs du compilateur s'affichent dans la console.
   Vérifié : les 6 exemples (4 à 7 Ko) et le microprogramme du mode direct (27 Ko sur 31,5 Ko) compilent.
   La bibliothèque téléchargée (branche master de Makeblock-Libraries, version 3.31.0) compile `src/MeMegaPi.cpp`
   (carte MegaPi) sans garde, ce qui casse la compilation pour la carte mCore : `installer_outils.py` l'entoure
   d'un `#if defined(__AVR_ATmega2560__)` (liste `CORRECTIONS`).
2. La page téléverse le `.hex` par Web Serial avec le protocole **STK500 v1** (celui d'`avrdude -c arduino`,
   documentation Atmel AVR061) : impulsion DTR, `30 20` → `14 10`, signature `1E 95 0F`, `50 20`, puis pour chaque page
   de 128 octets `55` (adresse en mots) + `64` (écriture) + `74` (relecture et comparaison), enfin `51 20`.
   Pas besoin d'avrdude.

Le programme envoyé remplace le **microprogramme du mode direct**. Le bouton « Installer le microprogramme du mode
direct » de la fenêtre d'envoi le recompile depuis les exemples de la bibliothèque Makeblock et le réinstalle.

## Mode direct

Protocole série des microprogrammes Makeblock (`mbot_firmware`), 115 200 bauds :
`FF 55 | longueur | indice | action | appareil | données` ; réponse `FF 55 | indice | type | valeur | 0D 0A`.
Appareils utilisés : 0 version, 1 ultrasons, 3 lumière (port 6), 5 deux moteurs, 8 LED (port 7, emplacement 2),
10 moteur, 14 télécommande, 17 suiveur de ligne, 30/31 broches, 34 buzzer, 35 bouton (port 7) ; `FF 55 02 00 04` arrête tout.
Les lectures de capteurs sont des questions au robot (`await`), une à la fois.

## À vérifier sur un vrai mBot1

1. **Envoi réel et mode direct** : **vérifiés sur un vrai mBot1 le 10 nov. 2026** (microprogramme de 27 Ko écrit et relu,
   mode direct connecté). Le microprogramme ne répond qu'environ 2 s après l'ouverture du port (chargeur, puis setup()) :
   `direct.js` redemande sa version pendant 8 s. Si la carte ne répond pas : pilote CH340, case « Afficher tous les
   ports série », port déjà ouvert. Reste à essayer sur le robot : un programme compilé envoyé en un clic.
2. **Numéros des LED** : « LED 1 » = indice 1 de `rgbled_7.setColor`, « LED 2 » = indice 2 ; le simulateur allume la
   LED 1 à droite, sur la photo, à une position approximative (`LEDS_PHOTO`), à confirmer.
3. Formats du mode direct : **relus dans le code du microprogramme** (`mbot_firmware.ino` de la bibliothèque, version
   06.01.107) : bouton (appareil 35, octet 0 → 1 si appuyé), télécommande (14), LED (indice 0 = toutes), moteurs (5),
   buzzer (34). Reste à confirmer sur le robot que le microprogramme d'usine d'un mBot donné parle le même protocole.
4. **Dimensions** du simulateur : roues de 6,6 cm et entraxe de 10,9 cm **mesurés sur la photo** `mbot1.png`
   (13 cm de large = 352 pixels, perspective comprise) ; 150 tr/min à 100 % **estimé**. À confirmer à la règle
   (`ROUE_D`, `ENTRAXE`, `RPM_100` en tête de `simulateur.js`), puis régler la durée du quart de tour de l'exemple « carré » (0,33 s).
5. **Écart des 2 capteurs** du suiveur de ligne (1,6 cm estimé, `LIGNE_L`).

## Tests rapides (console du navigateur)

- `mbot1Test.chargerExemple('ligne'); mbot1Test.genererArduino()` : code C++ d'un exemple.
- `Simulateur.etat()` : position, vitesses, capteurs du robot simulé.
- `TeleversementTest.lireHex(':0400000001020304F2\n:00000001FF')` → `[1, 2, 3, 4]`.
