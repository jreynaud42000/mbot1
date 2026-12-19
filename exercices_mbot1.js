// exercices_mbot1.js — exercices pas à pas de l'éditeur mBot1 (19/12/2026, repris de l'éditeur mBot2 à la demande de
// l'utilisateur ; même progression, même apparence). Projet d'aménagement des programmes de technologie du cycle 4
// (CSP, juin 2025), parties « La programmation d'une nouvelle fonctionnalité » et « La programmation des OST » :
//   5e : lire un programme fourni, retrouver ses entrées / sorties, modifier ses paramètres, tester ;
//   4e : compléter un programme pour un nouveau besoin (condition d'attente, ET / OU / NON, variables de mesures) ;
//   3e : décomposer en fonctions, programme principal, interface humain-machine, lien blocs / C++.
// Différences avec le mBot2 : pas d'encodeurs (déplacements et virages réglés par la durée : 0,33 s à 50 % ≈ un quart
// de tour dans le simulateur), pas d'écran (console de l'ordinateur, LED, buzzer), pas de listes (variables), pas de
// joystick (télécommande infrarouge), pas de capteur de couleur (arrêt sur la ligne noire), programme en C++.
//
// Chaque exercice : id (ne plus le changer : la progression s'y rattache), titre, type (blocs, question, simulation),
// consigne, indices (3, du plus vague au plus précis), piste (chargée à l'ouverture, facultatif), depart (blocs posés
// à l'ouverture), solution (blocs), et soit « question » { choix: [...], bonne: n° à partir de 0 }, soit « regle ».
// Règle (exercices.js) : bloc (type ou liste), champ {NOM: valeur}, entrees {ENTREE: nombre}, dans [types du bloc
// racine], ancetre (type d'un bloc parent), contient (bloc(s) à trouver dessous), min ; tous: [...] / ou: [...] ;
// simu: { piste, retour_cm, eloigne_cm, tour_deg } (revenir au départ), { sur_ligne, duree_s, parcours_cm } (suivre
// la ligne), { arret_ligne: true } (s'arrêter sur la ligne noire) : vérifié pendant la simulation.
(function () {
    'use strict';
    const N = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
    const T = t => ({ shadow: { type: 'text', fields: { TEXT: t } } });
    const bloc = (type, fields, inputs, extra) => Object.assign({ type }, fields ? { fields } : {}, inputs ? { inputs } : {}, extra || {});
    const val = b => ({ block: b });
    /** Enchaîne des blocs (next) et renvoie le premier. */
    function suite(...blocs) {
        for (let i = blocs.length - 2; i >= 0; i--) blocs[i].next = { block: blocs[i + 1] };
        return blocs[0];
    }
    const depart = (...corps) => [Object.assign(bloc('mb_demarrage', null, null, { x: 40, y: 40 }), corps.length ? { next: { block: suite(...corps) } } : {})];
    const toujours = (...corps) => bloc('mb_toujours', null, corps.length ? { DO: val(suite(...corps)) } : null);
    const si = (cond, alors, sinon) => bloc('controls_if', null, Object.assign({ IF0: val(cond) }, alors ? { DO0: val(alors) } : {}, sinon ? { ELSE: val(sinon) } : {}),
        sinon ? { extraState: { hasElse: true } } : {});
    const compare = (op, a, b) => bloc('logic_compare', { OP: op }, { A: val(a), B: b });
    const distance = () => bloc('mb_distance', { PORT: '3' });
    const rouler = (v, sens) => bloc('mb_mouvement', { SENS: sens || 'forward' }, { V: N(v) });
    const stop = () => bloc('mb_stop');
    const pendant = (sens, v, t) => bloc('mb_avancer_pendant', { SENS: sens }, { V: N(v), T: N(t) });
    const capteur = cote => bloc('mb_capteur_ligne', { COTE: cote, PORT: '2' });
    const ligneEst = etat => bloc('mb_ligne_est', { ETAT: etat, PORT: '2' });
    const roues = (g, d) => bloc('mb_roues', null, { G: N(g), D: N(d) });
    const led = c => bloc('mb_led_couleur', { LED: '0', COULEUR: c });
    const ecrire = entree => bloc('mb_print', null, { TEXTE: entree });
    const telecommande = code => bloc('mb_ir', { TOUCHE: code });
    const variable = (nom) => ({ id: 'v_' + nom });
    const lire = nom => bloc('variables_get', { VAR: variable(nom) });

    // Programme « éviter l'obstacle » : point de départ de la 5e
    const obstacle = (seuil = 15, vitesse = 50, alors, sinon) => depart(toujours(
        si(compare('LT', distance(), N(seuil)), alors || stop(), sinon || rouler(vitesse))));

    // Suivi de ligne à compléter (4.4) : les deux capteurs sur la ligne, seulement le gauche, [seulement le droit], aucun.
    const suiviLigne = (complet) => depart(toujours(bloc('controls_if', null, Object.assign(
        { IF0: val(ligneEst('0')), DO0: val(roues(40, 40)), IF1: val(ligneEst('1')), DO1: val(roues(5, 40)) },
        complet ? { IF2: val(ligneEst('2')), DO2: val(roues(40, 5)) } : {},
        { ELSE: val(roues(-30, -30)) }), { extraState: { elseIfCount: complet ? 2 : 1, hasElse: true } })));

    // Plus petite mesure (4.5) et moyenne (4.6) : variables, résultat écrit dans la console de l'ordinateur.
    const VARS_MINI = [{ name: 'mini', id: 'v_mini' }];
    const VARS_TOTAL = [{ name: 'total', id: 'v_total' }];
    const plusPetite = (complet) => depart(
        bloc('variables_set', { VAR: variable('mini') }, { VALUE: N(400) }),
        bloc('controls_repeat_ext', null, { TIMES: N(10), DO: val(suite(
            si(compare('LT', distance(), val(lire('mini'))),
                complet ? bloc('variables_set', { VAR: variable('mini') }, { VALUE: val(distance()) }) : null),
            bloc('mb_attendre', null, { S: N(0.5) }))) }),
        ecrire(val(lire('mini'))));
    const moyenne = (complet) => depart(
        bloc('variables_set', { VAR: variable('total') }, { VALUE: N(0) }),
        bloc('controls_repeat_ext', null, { TIMES: N(10), DO: val(suite(
            bloc('math_change', { VAR: variable('total') }, { DELTA: val(distance()) }),
            bloc('mb_attendre', null, { S: N(0.5) }))) }),
        ecrire(val(complet ? bloc('math_arithmetic', { OP: 'DIVIDE' }, { A: val(lire('total')), B: N(10) }) : lire('total'))));

    const demiTour = (x, y) => bloc('procedures_defnoreturn', { NAME: 'demi_tour' }, { STACK: val(suite(pendant('backward', 50, 0.5), pendant('turn_right', 50, 0.66))) }, { x, y });
    const appelDemiTour = () => bloc('procedures_callnoreturn', null, null, { extraState: { name: 'demi_tour' } });

    window.EXERCICES_MBOT1 = { niveaux: [
        { id: 'n5', titre: '5e · Lire et modifier un programme', exercices: [
            { id: '5.1', titre: 'Que fait ce programme ?', type: 'question', piste: 'obstacles',
              consigne: 'Le programme est déjà posé. Lance la simulation, observe le robot, puis choisis la bonne description.',
              indices: ['Lis les blocs de haut en bas : que se passe-t-il au démarrage, puis à chaque tour de la boucle ?',
                        'Le bloc « si … sinon » choisit entre deux actions selon la distance mesurée par les ultrasons.',
                        'Si l\'obstacle est à moins de 15 cm, le robot s\'arrête ; sinon, il avance à 50 %.'],
              question: { choix: ['Le robot tourne en rond sans s\'arrêter.', 'Le robot avance et s\'arrête à moins de 15 cm d\'un obstacle.',
                                  'Le robot recule quand il voit la ligne noire.'], bonne: 1 },
              depart: obstacle() },
            { id: '5.2', titre: 'Entrées et sorties', type: 'question', piste: 'obstacles',
              consigne: 'Dans ce programme, quelle est l\'entrée, c\'est-à-dire ce que le robot mesure pour décider ?',
              indices: ['Une entrée donne une information au programme ; une sortie agit (moteurs, LED, buzzer).',
                        'Cherche le bloc arrondi placé dans la condition du « si ».',
                        'La « distance mesurée par les ultrasons » vient du capteur à ultrasons : c\'est l\'entrée.'],
              question: { choix: ['Les deux moteurs des roues.', 'Le capteur à ultrasons.', 'Les LED de la carte mCore.'], bonne: 1 },
              depart: obstacle() },
            { id: '5.3', titre: 'Moins vite !', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot va trop vite : règle sa vitesse à 30 %, puis teste le programme dans le simulateur.',
              indices: ['La vitesse est un nombre écrit dans un des blocs de déplacement.',
                        'C\'est le bloc « avancer à … % », dans la partie « sinon ».',
                        'Clique sur le 50 du bloc « avancer à 50 % » et remplace-le par 30.'],
              regle: { bloc: 'mb_mouvement', champ: { SENS: 'forward' }, entrees: { V: 30 }, dans: ['mb_demarrage'] },
              depart: obstacle(), solution: obstacle(15, 30) },
            { id: '5.4', titre: 'Plus prudent : 25 cm', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot s\'arrête trop près de l\'obstacle. Modifie le programme pour qu\'il s\'arrête à moins de 25 cm.',
              indices: ['Le seuil de détection est le nombre auquel on compare la distance.',
                        'Il est dans le bloc de comparaison « distance < 15 ».',
                        'Remplace 15 par 25 dans « distance mesurée par les ultrasons < 15 ».'],
              regle: { bloc: 'logic_compare', entrees: { B: 25 }, contient: 'mb_distance', dans: ['mb_demarrage'] },
              depart: obstacle(), solution: obstacle(25) },
            { id: '5.5', titre: 'Tracer un carré', type: 'simulation', piste: 'libre',
              consigne: 'Fais tracer un carré au robot avec le bloc « répéter » : il doit revenir à son point de départ. Le virage de 0,33 s fait un quart de tour. Lance la simulation pour valider.',
              indices: ['Un carré : 4 côtés identiques et 4 virages identiques.',
                        'Le bloc « répéter 10 fois » (catégorie Boucles) évite de recopier les mêmes blocs : il faut 4 répétitions.',
                        'Mets « avancer à 50 % pendant 1 s » et « tourner à droite à 50 % pendant 0,33 s » dans « répéter 4 fois », sous « quand le programme démarre ».'],
              regle: { tous: [{ bloc: 'controls_repeat_ext', entrees: { TIMES: 4 }, contient: [{ bloc: 'mb_avancer_pendant', champ: { SENS: 'forward' } },
                                                                                               { bloc: 'mb_avancer_pendant', champ: { SENS: 'turn_right' } }] },
                              { simu: { piste: 'libre', retour_cm: 10, eloigne_cm: 20, tour_deg: 300 } }] },
              depart: depart(pendant('forward', 50, 1), pendant('turn_right', 50, 0.33)),
              solution: depart(bloc('controls_repeat_ext', null, { TIMES: N(4), DO: val(suite(pendant('forward', 50, 1), pendant('turn_right', 50, 0.33))) })) },
            { id: '5.6', titre: 'Rouge devant l\'obstacle', type: 'blocs', piste: 'obstacles',
              consigne: 'Ajoute un signal lumineux : les LED de la carte s\'allument en rouge quand le robot s\'arrête devant l\'obstacle, en vert quand il roule.',
              indices: ['Les blocs de lumière sont dans la catégorie « LED ».',
                        'Il faut un bloc « allumer les deux LED » dans chaque partie du « si … sinon ».',
                        'Mets « allumer les deux LED en rouge » sous « arrêter le robot », et « allumer les deux LED en vert » sous « avancer ».'],
              regle: { bloc: ['mb_led_couleur', 'mb_led_rvb'], ancetre: 'controls_if', min: 2 },
              depart: obstacle(), solution: obstacle(15, 50, suite(stop(), led('#ff0000')), suite(rouler(50), led('#00ff00'))) },
        ] },
        { id: 'n4', titre: '4e · Compléter et faire évoluer', exercices: [
            { id: '4.1', titre: 'Départ au bouton', type: 'blocs', piste: 'libre',
              consigne: 'Nouveau besoin : le robot ne doit partir que lorsqu\'on appuie sur le bouton de la carte mCore.',
              indices: ['Le programme doit attendre une action de l\'utilisateur avant de rouler : regarde la catégorie « Temps ».',
                        'Le bloc « attendre jusqu\'à … » met le programme en pause ; « le bouton de la carte est appuyé ? » est dans « Carte et télécommande ».',
                        'Pose « attendre jusqu\'à (le bouton de la carte est appuyé ?) » juste sous « quand le programme démarre ». Clique ensuite sur le bouton dans le simulateur.'],
              regle: { tous: [{ bloc: 'mb_attendre_jusqua', contient: 'mb_bouton', dans: ['mb_demarrage'] },
                              { bloc: 'mb_avancer_pendant', dans: ['mb_demarrage'] }] },
              depart: depart(pendant('forward', 50, 2)),
              solution: depart(bloc('mb_attendre_jusqua', null, { COND: val(bloc('mb_bouton')) }), pendant('forward', 50, 2)) },
            { id: '4.2', titre: 'Arrêt d\'urgence', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot doit aussi s\'arrêter quand on maintient le bouton de la carte appuyé : utilise l\'opérateur OU dans la condition.',
              indices: ['La condition doit être vraie dans deux cas : obstacle proche, ou bouton appuyé.',
                        'Le bloc « … ou … » est dans la catégorie « Logique » ; « le bouton de la carte est appuyé ? » est dans « Carte et télécommande ».',
                        'Construis « (distance < 15) ou (le bouton de la carte est appuyé ?) » et mets-le dans le « si ».'],
              regle: { bloc: 'logic_operation', champ: { OP: 'OR' }, contient: ['mb_distance', 'mb_bouton'], dans: ['mb_demarrage'] },
              depart: obstacle(),
              solution: depart(toujours(si(bloc('logic_operation', { OP: 'OR' }, {
                  A: val(compare('LT', distance(), N(15))), B: val(bloc('mb_bouton')) }), stop(), rouler(50)))) },
            { id: '4.3', titre: 'Rester dans la zone', type: 'blocs', piste: 'zone',
              consigne: 'Le robot avance seulement tant que son capteur gauche ne voit PAS la ligne noire ; sinon il s\'arrête. Utilise l\'opérateur NON.',
              indices: ['« NON » inverse une condition : vraie devient fausse, fausse devient vraie.',
                        'Le bloc « non … » est dans « Logique » ; « le capteur … du suiveur de ligne voit la ligne ? » est dans « Capteurs ».',
                        'Dans « répéter indéfiniment » : si « non (le capteur gauche du suiveur de ligne voit la ligne ?) » alors avancer, sinon arrêter le robot.'],
              regle: { bloc: 'logic_negate', contient: { bloc: ['mb_capteur_ligne', 'mb_ligne_est'] }, ancetre: 'controls_if', dans: ['mb_demarrage'] },
              depart: depart(toujours()),
              solution: depart(toujours(si(bloc('logic_negate', null, { BOOL: val(capteur('gauche')) }), rouler(40), stop()))) },
            { id: '4.4', titre: 'Suivre la ligne', type: 'simulation', piste: 'ovale',
              consigne: 'Complète le suivi de ligne : quand seul le capteur droit voit la ligne, le robot tourne à droite (roue gauche 40 %, roue droite 5 %). Il doit suivre l\'ovale pendant 15 secondes.',
              indices: ['Le programme gère déjà : les deux capteurs sur la ligne, seulement le gauche, aucun. Il manque un cas.',
                        'Ajoute un « sinon si » au bloc « si » (roue dentée du bloc), pour le cas « seulement le droit sur la ligne ».',
                        'Dans ce « sinon si » : « le suiveur de ligne indique seulement le droit sur la ligne ? », puis « vitesse roue gauche 40 % droite 5 % ».'],
              regle: { tous: [{ bloc: 'mb_ligne_est', champ: { ETAT: '2' }, ancetre: 'controls_if' },
                              { simu: { piste: 'ovale', sur_ligne: 0.8, duree_s: 15, parcours_cm: 150 } }] },
              depart: suiviLigne(false), solution: suiviLigne(true) },
            { id: '4.5', titre: 'La plus petite mesure', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot fait 10 mesures. Complète le programme : quand une mesure est plus petite que « mini », elle devient la nouvelle valeur de « mini ». La console affiche ensuite la plus petite distance.',
              indices: ['Une variable garde une valeur en mémoire : ici, la plus petite distance trouvée jusque-là.',
                        'Le bloc « mettre … à … » est dans la catégorie « Variables ».',
                        'Dans le « si », pose « mettre mini à (distance mesurée par les ultrasons) ».'],
              regle: { bloc: 'variables_set', contient: 'mb_distance', ancetre: 'controls_if' },
              depart: { blocks: plusPetite(false), variables: VARS_MINI }, solution: { blocks: plusPetite(true), variables: VARS_MINI } },
            { id: '4.6', titre: 'La moyenne', type: 'blocs', piste: 'obstacles',
              consigne: 'Le programme additionne 10 mesures dans « total ». Modifie l\'affichage dans la console pour montrer la moyenne des mesures.',
              indices: ['La moyenne de 10 valeurs, c\'est leur somme partagée en 10.',
                        'Le bloc de calcul « … ÷ … » est dans la catégorie « Maths » (choisis la division dans la liste).',
                        'Dans « écrire … dans la console », remplace « total » par « total ÷ 10 ».'],
              regle: { bloc: 'math_arithmetic', champ: { OP: 'DIVIDE' }, entrees: { B: 10 }, contient: 'variables_get', ancetre: 'mb_print' },
              depart: { blocks: moyenne(false), variables: VARS_TOTAL }, solution: { blocks: moyenne(true), variables: VARS_TOTAL } },
        ] },
        { id: 'n3', titre: '3e · Concevoir et structurer', exercices: [
            { id: '3.1', titre: 'Ma première fonction', type: 'blocs', piste: 'libre',
              consigne: 'Crée une fonction « demi_tour » qui fait reculer le robot pendant 0,5 s puis tourner à droite pendant 0,66 s (un demi-tour), à 50 %.',
              indices: ['Une fonction regroupe des blocs sous un nom : on peut ensuite l\'appeler autant de fois qu\'on veut.',
                        'Dans la catégorie « Fonctions », prends « pour faire quelque chose » et renomme-le « demi_tour ».',
                        'Mets dedans « reculer à 50 % pendant 0,5 secondes » puis « tourner à droite à 50 % pendant 0,66 secondes ».'],
              regle: { bloc: 'procedures_defnoreturn', contient: [{ bloc: 'mb_avancer_pendant', champ: { SENS: 'backward' } },
                                                                   { bloc: 'mb_avancer_pendant', champ: { SENS: 'turn_right' } }] },
              depart: depart(), solution: depart().concat([demiTour(40, 160)]) },
            { id: '3.2', titre: 'Programme principal', type: 'blocs', piste: 'obstacles',
              consigne: 'La fonction « demi_tour » existe. Dans le programme principal, appelle-la au lieu d\'arrêter le robot devant un obstacle.',
              indices: ['Le programme principal décide quand faire le demi-tour ; la fonction dit comment le faire.',
                        'Le bloc d\'appel « demi_tour » apparaît dans la catégorie « Fonctions ».',
                        'Remplace « arrêter le robot » par « demi_tour » dans la partie « alors » du « si ».'],
              regle: { bloc: 'procedures_callnoreturn', ancetre: 'controls_if', dans: ['mb_demarrage'] },
              depart: obstacle().concat([demiTour(40, 260)]),
              solution: obstacle(15, 50, appelDemiTour()).concat([demiTour(40, 260)]) },
            { id: '3.3', titre: 'Piloter à la télécommande', type: 'blocs', piste: 'libre',
              consigne: 'Crée une interface : les LED s\'allument en vert au démarrage (« prêt ») ; touche ▲ de la télécommande, le robot avance pendant 1 s ; touche ▼, il recule pendant 1 s.',
              indices: ['Le robot surveille la télécommande sans arrêt : il faut « répéter indéfiniment » et un « si » par touche.',
                        '« la touche … de la télécommande est appuyée ? » est dans « Carte et télécommande » ; choisis ▲ (haut) et ▼ (bas).',
                        'Sous « quand le programme démarre » : « allumer les deux LED en vert », puis « répéter indéfiniment » avec « si touche ▲ alors avancer à 50 % pendant 1 s » et « si touche ▼ alors reculer à 50 % pendant 1 s ».'],
              regle: { tous: [{ bloc: 'controls_if', contient: [{ bloc: 'mb_ir', champ: { TOUCHE: '64' } }, { bloc: 'mb_avancer_pendant', champ: { SENS: 'forward' } }] },
                              { bloc: 'controls_if', contient: [{ bloc: 'mb_ir', champ: { TOUCHE: '25' } }, { bloc: 'mb_avancer_pendant', champ: { SENS: 'backward' } }] },
                              { bloc: ['mb_led_couleur', 'mb_led_rvb'], dans: ['mb_demarrage'] }] },
              depart: depart(),
              solution: depart(led('#00ff00'), toujours(
                  si(telecommande('64'), pendant('forward', 50, 1)),
                  si(telecommande('25'), pendant('backward', 50, 1)))) },
            { id: '3.4', titre: 'Du bloc au C++', type: 'question', piste: 'obstacles',
              consigne: 'Ouvre le panneau « Code ». Quelle instruction C++ correspond au bloc « distance mesurée par les ultrasons » ?',
              indices: ['Le panneau « Code » (bouton du bandeau) montre le programme C++ (Arduino) que reçoit la carte mCore.',
                        'Chaque capteur est un objet de la bibliothèque MeMCore, nommé d\'après son rôle et son port.',
                        'Le capteur à ultrasons, branché sur le port 3, s\'appelle « ultrasonic_3 » ; on lui demande sa distance en cm.'],
              question: { choix: ['lightsensor_6.read()', 'ultrasonic_3.distanceCm()', 'motor_9.run(-v)'], bonne: 1 },
              depart: obstacle() },
            { id: '3.5', titre: 'Projet livreur', type: 'simulation', piste: 'zone',
              consigne: 'Le robot livre un colis : il avance, s\'arrête sur la ligne noire qui borde la zone et allume ses LED en vert (« livré »). Lance la simulation pour valider.',
              indices: ['Décompose : avancer jusqu\'à voir la ligne, puis s\'arrêter, puis signaler la livraison.',
                        '« le capteur … du suiveur de ligne voit la ligne ? » est dans « Capteurs » ; « attendre jusqu\'à » est dans « Temps ».',
                        '« avancer à 30 % », « attendre jusqu\'à (le capteur gauche du suiveur de ligne voit la ligne ?) », « arrêter le robot », « allumer les deux LED en vert ».'],
              regle: { tous: [{ bloc: 'mb_attendre_jusqua', contient: { bloc: ['mb_capteur_ligne', 'mb_ligne_est'] } }, { simu: { piste: 'zone', arret_ligne: true } }] },
              depart: depart(),
              solution: depart(rouler(30), bloc('mb_attendre_jusqua', null, { COND: val(capteur('gauche')) }), stop(), led('#00ff00')) },
        ] },
    ] };
})();
