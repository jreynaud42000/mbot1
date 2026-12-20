// blocs.js — blocs du mBot1 (carte mCore, ATmega328P compatible Arduino Uno), generateur C++ Arduino (bibliotheque
// MeMCore de Makeblock, forme proche du code produit par mBlock en mode Arduino) et generateur « SIMU » (JavaScript
// asynchrone execute par le simulateur, simulateur.js, ET par le mode direct sur le vrai robot, direct.js).
//
// Conventions choisies pour les eleves : sur tous les blocs, une vitesse POSITIVE fait avancer la roue, en % (-100 a 100).
// Sur le vrai robot, le moteur gauche (M1) est monte en miroir : le generateur C++ inverse son signe
// (avancer = motor_9.run(-v) ; motor_10.run(v), comme le code produit par mBlock). 100 % = 255 (pleine tension).
// Sources : bibliotheque Makeblock-Libraries (MeMCore.h, MeDCMotor, MeUltrasonicSensor, MeLineFollower, MeRGBLed,
// MeBuzzer, MeLightSensor, MeIR, MePort) et code Arduino genere par mBlock pour le mBot.

(function () {
    'use strict';

    // ==========================================
    // 1. DEFINITIONS DES BLOCS
    // ==========================================
    const PORTS = [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']];
    const avecDefaut = (defaut) => [[defaut, defaut]].concat(PORTS.filter(p => p[0] !== defaut));   // premier choix = port habituel
    const PORTS_ANALOGIQUES = [['3', '3'], ['4', '4']];   // ports 1 et 2 : broches numeriques seulement (MeMCore.h)
    const BROCHES = [['1', '1'], ['2', '2']];
    const LEDS = [['les deux LED', '0'], ['la LED 1', '1'], ['la LED 2', '2']];
    const MOTEURS = [['gauche (M1)', 'M1'], ['droit (M2)', 'M2']];
    const NOTES = [['do', '262'], ['ré', '294'], ['mi', '330'], ['fa', '349'], ['sol', '392'], ['la', '440'], ['si', '494'], ['do aigu', '523']];
    const DUREES = [['1/4 de temps', '0.125'], ['1/2 temps', '0.25'], ['1 temps', '0.5'], ['2 temps', '1']];   // 1 temps = 0,5 s (tempo 120)
    // Codes des touches de la telecommande infrarouge du mBot (protocole NEC, valeurs de MeIR.h et de mBlock).
    const TOUCHES_IR = [['A', '69'], ['B', '70'], ['C', '71'], ['D', '68'], ['E', '67'], ['F', '13'],
                        ['▲ (haut)', '64'], ['▼ (bas)', '25'], ['◀ (gauche)', '7'], ['▶ (droite)', '9'], ['⚙ (réglage)', '21'],
                        ['0', '22'], ['1', '12'], ['2', '24'], ['3', '94'], ['4', '8'], ['5', '28'], ['6', '90'], ['7', '66'], ['8', '82'], ['9', '74']];
    // Valeur renvoyee par MeLineFollower.readSensors() : bit 1 = capteur gauche (S1), bit 0 = capteur droit (S2), 0 = sur le noir.
    const ETATS_LIGNE = [['les deux capteurs sur la ligne', '0'], ['seulement le gauche sur la ligne', '1'],
                         ['seulement le droit sur la ligne', '2'], ['aucun capteur sur la ligne', '3']];

    const nombre = (nom) => ({ type: 'input_value', name: nom, check: 'Number' });
    const valeur = (nom) => ({ type: 'input_value', name: nom });
    const menu = (nom, options) => ({ type: 'field_dropdown', name: nom, options });
    const instr = (def) => Object.assign({ previousStatement: null, nextStatement: null, inputsInline: true }, def);
    const reporteur = (def, sortie) => Object.assign({ output: sortie === undefined ? 'Number' : sortie, inputsInline: true }, def);

    // Champ couleur (field_colour) : plugin officiel @blockly/field-colour depuis Blockly 11.
    if (window.registerFieldColour && !Blockly.registry.hasItem('field', 'field_colour')) window.registerFieldColour();
    Blockly.defineBlocksWithJsonArray([
        // ----- Evenements -----
        { type: 'mb_demarrage', message0: 'quand le programme démarre', nextStatement: null,
          tooltip: 'Les blocs placés dessous s\'exécutent au démarrage du robot (ou au lancement de la simulation). Pour répéter, utilisez « répéter indéfiniment ».' },

        // ----- Controle -----
        instr({ type: 'mb_attendre', message0: 'attendre %1 secondes', args0: [nombre('S')], tooltip: 'Met le programme en pause pendant cette durée (en secondes).' }),
        instr({ type: 'mb_attendre_jusqua', message0: 'attendre jusqu\'à %1', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
          tooltip: 'Met le programme en pause jusqu\'à ce que la condition devienne vraie.' }),
        instr({ type: 'mb_toujours', message0: 'répéter indéfiniment %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
          nextStatement: undefined, tooltip: 'Répète les blocs à l\'intérieur sans jamais s\'arrêter.' }),

        // ----- Deplacements -----
        instr({ type: 'mb_avancer_pendant', message0: '%1 à %2 % pendant %3 secondes',
          args0: [menu('SENS', [['avancer', 'forward'], ['reculer', 'backward'], ['tourner à gauche', 'turn_left'], ['tourner à droite', 'turn_right']]), nombre('V'), nombre('T')],
          tooltip: 'Le robot bouge à cette vitesse (0 à 100 % de la puissance des moteurs) pendant cette durée, puis s\'arrête. Pour tourner, il pivote sur place.' }),
        instr({ type: 'mb_mouvement', message0: '%1 à %2 %',
          args0: [menu('SENS', [['avancer', 'forward'], ['reculer', 'backward'], ['tourner à gauche', 'turn_left'], ['tourner à droite', 'turn_right']]), nombre('V')],
          tooltip: 'Démarre le mouvement sans s\'arrêter : le robot continue jusqu\'au prochain bloc de déplacement ou « arrêter le robot ».' }),
        instr({ type: 'mb_roues', message0: 'vitesse roue gauche %1 % droite %2 %', args0: [nombre('G'), nombre('D')],
          tooltip: 'Règle la vitesse de chaque roue, de -100 % à 100 %. Positif : la roue fait avancer le robot. Deux vitesses différentes : le robot tourne.' }),
        instr({ type: 'mb_stop', message0: 'arrêter le robot', tooltip: 'Arrête les deux moteurs.' }),

        // ----- Moteurs -----
        instr({ type: 'mb_moteur', message0: 'faire tourner le moteur %1 à %2 %', args0: [menu('PORT', MOTEURS), nombre('V')],
          tooltip: 'Fait tourner un seul moteur, de -100 % à 100 %. Positif : la roue fait avancer le robot.' }),
        instr({ type: 'mb_moteur_stop', message0: 'arrêter le moteur %1', args0: [menu('PORT', MOTEURS)], tooltip: 'Arrête ce moteur.' }),

        // ----- Capteurs -----
        reporteur({ type: 'mb_distance', message0: 'distance mesurée par les ultrasons (cm), port %1', args0: [menu('PORT', avecDefaut('3'))],
          tooltip: 'Distance de l\'obstacle devant le capteur à ultrasons, de 3 à 400 cm (400 si rien n\'est détecté). Le capteur est branché sur le port 3 du mBot.' }),
        reporteur({ type: 'mb_capteur_ligne', message0: 'le capteur %1 du suiveur de ligne voit la ligne ? port %2',
          args0: [menu('COTE', [['gauche', 'gauche'], ['droit', 'droit']]), menu('PORT', avecDefaut('2'))],
          tooltip: 'Vrai si ce capteur est au-dessus de la ligne noire (sa LED bleue s\'éteint). Le suiveur de ligne est branché sur le port 2 du mBot.' }, 'Boolean'),
        reporteur({ type: 'mb_ligne_est', message0: 'le suiveur de ligne indique %1 ? port %2', args0: [menu('ETAT', ETATS_LIGNE), menu('PORT', avecDefaut('2'))],
          tooltip: 'Vrai si les deux capteurs du suiveur de ligne sont dans cette situation.' }, 'Boolean'),
        reporteur({ type: 'mb_ligne_valeur', message0: 'valeur du suiveur de ligne (0 à 3), port %1', args0: [menu('PORT', avecDefaut('2'))],
          tooltip: '0 : les deux capteurs sur la ligne ; 1 : seulement le gauche ; 2 : seulement le droit ; 3 : aucun.' }),
        reporteur({ type: 'mb_lumiere', message0: 'lumière ambiante (0 à 1023)',
          tooltip: 'Lumière reçue par le capteur de la carte mCore : petite valeur dans le noir, grande valeur en pleine lumière.' }),

        // ----- Carte et telecommande -----
        reporteur({ type: 'mb_bouton', message0: 'le bouton de la carte est appuyé ?', tooltip: 'Vrai tant que le bouton de la carte mCore est enfoncé.' }, 'Boolean'),
        reporteur({ type: 'mb_ir', message0: 'la touche %1 de la télécommande est appuyée ?', args0: [menu('TOUCHE', TOUCHES_IR)],
          tooltip: 'Vrai tant que cette touche de la télécommande infrarouge est appuyée (télécommande tournée vers le récepteur de la carte).' }, 'Boolean'),
        reporteur({ type: 'mb_chrono', message0: 'chronomètre (s)', tooltip: 'Temps écoulé en secondes depuis le démarrage ou la dernière remise à zéro.' }),
        instr({ type: 'mb_chrono_raz', message0: 'remettre le chronomètre à zéro', tooltip: 'Le chronomètre repart de 0.' }),

        // ----- LED -----
        instr({ type: 'mb_led_couleur', message0: 'allumer %1 en %2', args0: [menu('LED', LEDS), { type: 'field_colour', name: 'COULEUR', colour: '#ff0000' }],
          tooltip: 'Allume une des deux LED de la carte mCore (ou les deux) dans cette couleur.' }),
        instr({ type: 'mb_led_rvb', message0: 'allumer %1 rouge %2 vert %3 bleu %4', args0: [menu('LED', LEDS), nombre('R'), nombre('V'), nombre('B')],
          tooltip: 'Allume une LED avec un mélange de rouge, vert et bleu (chacun de 0 à 255).' }),
        instr({ type: 'mb_led_eteindre', message0: 'éteindre %1', args0: [menu('LED', LEDS)], tooltip: 'Éteint une LED de la carte, ou les deux.' }),

        // ----- Son -----
        instr({ type: 'mb_son_note', message0: 'jouer la note %1 pendant %2', args0: [menu('NOTE', NOTES), menu('DUREE', DUREES)],
          tooltip: 'Joue une note de musique avec le buzzer de la carte. Un temps dure une demi-seconde.' }),
        instr({ type: 'mb_son_frequence', message0: 'jouer un son de %1 Hz pendant %2 secondes', args0: [nombre('F'), nombre('T')],
          tooltip: 'Joue un son de cette fréquence (100 à 5000 Hz). Grave : petite fréquence, aigu : grande fréquence. Le programme attend la fin du son.' }),

        // ----- Ports RJ25 -----
        reporteur({ type: 'mb_port_analogique', message0: 'valeur analogique du port %1 broche %2 (0 à 1023)', args0: [menu('PORT', PORTS_ANALOGIQUES), menu('BROCHE', BROCHES)],
          tooltip: 'Tension lue sur une broche d\'un port RJ25 (0 = 0 V, 1023 = 5 V). Seuls les ports 3 et 4 ont des entrées analogiques.' }),
        reporteur({ type: 'mb_port_numerique', message0: 'la broche %2 du port %1 est à l\'état haut ?', args0: [menu('PORT', PORTS), menu('BROCHE', BROCHES)],
          tooltip: 'Vrai si la broche reçoit 5 V (état haut), faux si elle est à 0 V.' }, 'Boolean'),
        instr({ type: 'mb_port_ecrire', message0: 'mettre la broche %2 du port %1 à l\'état %3', args0: [menu('PORT', PORTS), menu('BROCHE', BROCHES), menu('ETAT', [['5 V (haut)', 'HIGH'], ['0 V (bas)', 'LOW']])],   // aucun mot commun : Blockly sortirait « V) » du menu
          tooltip: 'Envoie 5 V (haut) ou 0 V (bas) sur une broche d\'un port RJ25, par exemple pour un module LED.' }),

        // ----- Ordinateur -----
        instr({ type: 'mb_print', message0: 'écrire %1 dans la console de l\'ordinateur', args0: [valeur('TEXTE')],
          tooltip: 'Envoie un texte à l\'ordinateur par le câble USB (console, bouton « Écouter le robot »). Utile pour lire des mesures.' }),
    ]);

    // ==========================================
    // 1 bis. SCENE A LUTINS (extension « Scène », scene.js ; dec. 2026, demande de l'utilisateur)
    // ==========================================
    // Repris de l'editeur Maqueen (memes 23 blocs, memes lutins). Simulateur et mode direct seulement : le robot n'a pas
    // d'ecran, le C++ les ignore (un commentaire le signale). Les menus de lutins viennent de scene.js (EB_scene).
    const COULEUR_SCENE = '#2563EB';
    const SCENE = () => window.EB_scene || { LUTINS: [{ id: 'TSBot', nom: 'TS-Bot', x: 0, y: 0, r: 45, costumes: [0, 0] }], FONDS: [{ id: 'Prairie', nom: 'Prairie' }], TOUCHES: [['espace', ' ']], idTouche: k => k, lutinChoisi: () => 'TSBot' };
    const menuLutin = () => new Blockly.FieldDropdown(() => SCENE().LUTINS.map(l => [l.nom, l.id]));
    const menuAutre = (bord) => new Blockly.FieldDropdown(() => (bord ? [['le bord', 'bord']] : []).concat(SCENE().LUTINS.map(l => [l.nom, l.id])));
    const menuTouche = () => new Blockly.FieldDropdown(() => SCENE().TOUCHES.map(([nom, k]) => [nom, SCENE().idTouche(k)]));
    const SIMU_SEULEMENT = ' Simulation seulement : le robot n\'a pas d\'écran, ce bloc n\'y fait rien.';
    const BLOCS_SCENE = [];
    /** Bloc de la scene : « [lutin] texte… », le lutin choisi sur la scene par defaut. */
    function blocScene(type, construire, tooltip, opts) {
        opts = opts || {};
        BLOCS_SCENE.push(type);
        Blockly.Blocks[type] = { init: function () {
            construire.call(this);
            if (this.getField('LUTIN')) { const choisi = SCENE().lutinChoisi(); if (SCENE().LUTINS.some(l => l.id === choisi)) this.setFieldValue(choisi, 'LUTIN'); }
            this.setInputsInline(true);
            if (opts.sortie) this.setOutput(true, opts.sortie);
            else if (opts.chapeau) this.setNextStatement(true, null);
            else { this.setPreviousStatement(true, null); this.setNextStatement(true, null); }
            this.setColour(COULEUR_SCENE);
            this.setTooltip(tooltip + SIMU_SEULEMENT);
        } };
    }
    // --- Mouvement
    blocScene('scene_avancer', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('avancer de');
        this.appendDummyInput().appendField('pas');
    }, 'Avance le lutin dans sa direction (90 = vers la droite, 0 = vers le haut).');
    blocScene('scene_tourner', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('tourner')
            .appendField(new Blockly.FieldDropdown([['↻ à droite', '1'], ['↺ à gauche', '-1']]), 'SENS');
        this.appendValueInput('N').setCheck('Number').appendField('de');
        this.appendDummyInput().appendField('degrés');
    }, 'Fait tourner le lutin sur lui-même.');
    blocScene('scene_aller_xy', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('X').setCheck('Number').appendField('aller à x :');
        this.appendValueInput('Y').setCheck('Number').appendField('y :');
    }, 'Place le lutin au point (x ; y) : x de -240 à 240, y de -180 à 180, le centre de la scène est (0 ; 0).');
    blocScene('scene_aller_vers', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('aller à')
            .appendField(new Blockly.FieldDropdown(() => [['position aléatoire', '_aleatoire'], ['centre de la scène', '_centre']]
                .concat(SCENE().LUTINS.map(l => [l.nom, l.id]))), 'CIBLE');
    }, 'Place le lutin au hasard sur la scène, au centre, ou sur un autre lutin.');
    blocScene('scene_glisser', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('S').setCheck('Number').appendField('glisser en');
        this.appendValueInput('X').setCheck('Number').appendField('s à x :');
        this.appendValueInput('Y').setCheck('Number').appendField('y :');
    }, 'Déplace le lutin en douceur jusqu\'au point (x ; y), en autant de secondes.');
    blocScene('scene_orienter', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('D').setCheck('Number').appendField('s\'orienter à');
    }, 'Direction du lutin en degrés : 90 = droite, -90 = gauche, 0 = haut, 180 = bas.');
    blocScene('scene_orienter_vers', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('s\'orienter vers').appendField(menuAutre(false), 'AUTRE');
    }, 'Tourne le lutin vers un autre lutin.');
    blocScene('scene_ajouter_xy', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('ajouter');
        this.appendDummyInput().appendField('à').appendField(new Blockly.FieldDropdown([['x', 'x'], ['y', 'y']]), 'AXE');
    }, 'Déplace le lutin horizontalement (x) ou verticalement (y). Un nombre négatif va à gauche ou vers le bas.');
    blocScene('scene_mettre_xy', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('mettre')
            .appendField(new Blockly.FieldDropdown([['x', 'x'], ['y', 'y']]), 'AXE');
        this.appendValueInput('N').setCheck('Number').appendField('à');
    }, 'Change seulement x ou seulement y.');
    blocScene('scene_rebondir', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('rebondir si le bord est atteint');
    }, 'Si le lutin touche un bord de la scène, il repart dans l\'autre sens. À mettre dans « répéter indéfiniment » après « avancer ».');
    blocScene('scene_valeur', function () {
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([['abscisse x', 'x'], ['ordonnée y', 'y'], ['direction', 'direction'], ['taille', 'taille']]), 'VALEUR')
            .appendField('de').appendField(menuLutin(), 'LUTIN');
    }, 'Position, direction ou taille (en %) du lutin.', { sortie: 'Number' });
    // --- Apparence
    const menuDire = () => new Blockly.FieldDropdown([['dire', 'dire'], ['penser', 'penser']]);
    blocScene('scene_dire', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField(menuDire(), 'MODE');
        this.appendValueInput('TEXTE');
    }, 'Affiche une bulle au-dessus du lutin, jusqu\'à la prochaine bulle. Un texte vide efface la bulle.');
    blocScene('scene_dire_duree', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField(menuDire(), 'MODE');
        this.appendValueInput('TEXTE');
        this.appendValueInput('S').setCheck('Number').appendField('pendant');
        this.appendDummyInput().appendField('secondes');
    }, 'Affiche une bulle au-dessus du lutin pendant quelques secondes ; le programme attend la fin.');
    // Costumes du lutin choisi dans le bloc : deux pour la plupart des lutins, 22 nommes pour TS-Bot.
    const optionsCostumes = idLutin => {
        const l = SCENE().LUTINS.find(x => x.id === idLutin) || SCENE().LUTINS[0];
        return [['le costume suivant', '0']].concat((l.costumes || [0, 0]).map((c, i) =>
            [l.nomsCostumes ? 'le costume ' + (i + 1) + ' : ' + l.nomsCostumes[i] : 'le costume ' + (i + 1), String(i + 1)]));
    };
    blocScene('scene_costume', function () {
        const bloc = this;
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('basculer sur')
            .appendField(new Blockly.FieldDropdown(function () {
                const b = (this && this.getSourceBlock && this.getSourceBlock()) || bloc;
                return optionsCostumes(b && b.getFieldValue('LUTIN'));
            }), 'COSTUME');
        // Lutin change : un costume qu'il n'a pas (n° 15 pour la Balle) revient au « costume suivant ».
        this.getField('LUTIN').setValidator(function (id) {
            const l = SCENE().LUTINS.find(x => x.id === id);
            if (l && Number(bloc.getFieldValue('COSTUME')) > l.costumes.length) setTimeout(() => bloc.setFieldValue('0', 'COSTUME'));
            return id;
        });
    }, 'Change le dessin du lutin. TS-Bot a 22 costumes (neutre, marche, course, saut, émotions, en clair et en sombre) ; les autres lutins en ont deux. « Le costume suivant » passe au costume d\'après, puis revient au premier : les alterner donne l\'impression qu\'il marche, nage ou vole.');
    blocScene('scene_fond', function () {
        this.appendDummyInput().appendField('basculer sur l\'arrière-plan')
            .appendField(new Blockly.FieldDropdown(() => SCENE().FONDS.map(f => [f.nom, f.id])), 'FOND');
    }, 'Change le décor de la scène.');
    blocScene('scene_taille_ajouter', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('ajouter');
        this.appendDummyInput().appendField('à la taille');
    }, 'Agrandit (nombre positif) ou rapetisse (négatif) le lutin. Taille de 10 à 300 %.');
    blocScene('scene_taille_mettre', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('mettre la taille à');
        this.appendDummyInput().appendField('%');
    }, 'Taille du lutin en pour cent : 100 = taille normale, de 10 à 300.');
    blocScene('scene_montrer', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN')
            .appendField(new Blockly.FieldDropdown([['montrer', 'true'], ['cacher', 'false']]), 'ACTION');
    }, 'Fait apparaître ou disparaître le lutin. Un lutin caché ne touche rien.');
    // --- Evenements (chapeaux, comme « quand le programme démarre » : les blocs se placent dessous)
    blocScene('scene_quand_clic', function () {
        this.appendDummyInput().appendField('quand le lutin').appendField(menuLutin(), 'LUTIN').appendField('est cliqué');
    }, 'Les blocs placés dessous s\'exécutent à chaque clic sur ce lutin, dans la scène. Programme arrêté : le clic le lance.', { chapeau: true });
    blocScene('scene_quand_touche', function () {
        this.appendDummyInput().appendField('quand la touche').appendField(menuTouche(), 'TOUCHE').appendField('est pressée');
    }, 'Les blocs placés dessous s\'exécutent quand on appuie sur cette touche du clavier. Cliquez d\'abord sur la scène pour qu\'elle reçoive le clavier.', { chapeau: true });
    blocScene('scene_quand_contact', function () {
        this.appendDummyInput().appendField('quand le lutin').appendField(menuLutin(), 'LUTIN').appendField('touche').appendField(menuAutre(true), 'AUTRE');
    }, 'Les blocs placés dessous s\'exécutent une fois au moment où le lutin touche le bord de la scène ou un autre lutin.', { chapeau: true });
    // --- Capteurs
    blocScene('scene_touche_bool', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('touche').appendField(menuAutre(true), 'AUTRE').appendField('?');
    }, 'Vrai si le lutin touche le bord de la scène ou l\'autre lutin.', { sortie: 'Boolean' });
    blocScene('scene_touche_pressee', function () {
        this.appendDummyInput().appendField('touche').appendField(menuTouche(), 'TOUCHE').appendField('pressée ?');
    }, 'Vrai tant que cette touche du clavier est enfoncée (la scène doit avoir été cliquée).', { sortie: 'Boolean' });
    const CHAPEAUX_SCENE = ['scene_quand_clic', 'scene_quand_touche', 'scene_quand_contact'];

    // ==========================================
    // 1 ter. IA (dec. 2026, reprise d'EasyBloc micro:bit ; fenetre IA : ia.js, ia-immediat.js, liaison : ia_mbot1.js)
    // ==========================================
    // L'ordinateur reconnait (camera, micro) ; le programme recoit seulement le nom de la classe : en simulation et en
    // mode direct par le pilote R.ia (ia_mbot1.js), sur le robot programme par le cable USB (lignes « IA:... », _ia_traiter).
    const COULEUR_IA = '#607610';   // vert olive de la categorie IA du micro:bit
    const TYPES_IA = [['vision', 'vision'], ['son', 'son']];
    const BLOCS_IA = [];
    const CHAPEAUX_IA = ['ia_lorsque_reconnu', 'ia_qr_lorsque_lu'];
    // Choix de la classe : menu des classes connues de la fenetre IA (window.iaClassesConnues, ia.js) plus
    // « ✎ autre nom… ». La valeur reste un texte libre : un programme ouvert avant l'apprentissage garde ses classes.
    const AUTRE_CLASSE_IA = '__autre__';
    class ChampClasseIA extends Blockly.FieldDropdown {
        constructor(valeur) {
            super(function () {
                const actuelle = this.getValue() || valeur;
                const bloc = this.getSourceBlock();
                const genre = bloc ? bloc.getFieldValue('TYPE') : 'vision';
                const noms = typeof window.iaClassesConnues === 'function' ? window.iaClassesConnues(genre) : [];
                const options = noms.map(n => [n, n]);
                if (!noms.some(n => window.slugIA(n) === window.slugIA(actuelle))) options.unshift([actuelle, actuelle]);
                options.push(['✎ autre nom…', AUTRE_CLASSE_IA]);
                return options;
            }, function (nouvelle) {
                if (nouvelle !== AUTRE_CLASSE_IA) return nouvelle;
                Blockly.dialog.prompt('Nom de la classe (comme dans la fenêtre IA) :', this.getValue() || '', reponse => {
                    if (reponse && reponse.trim()) this.setValue(reponse.trim());
                });
                return null;
            });
            this.setValue(valeur);
        }
        doClassValidation_(nouvelle) { return typeof nouvelle === 'string' && nouvelle.trim() ? nouvelle : null; }
        doValueUpdate_(nouvelle) {   // le menu en cache peut ignorer une valeur qui vient d'arriver
            super.doValueUpdate_(nouvelle);
            this.selectedOption = this.getOptions(false).find(o => o[1] === nouvelle) || [nouvelle, nouvelle];
        }
    }
    function blocIA(type, construire, tooltip, opts) {
        opts = opts || {};
        BLOCS_IA.push(type);
        Blockly.Blocks[type] = { init: function () {
            construire.call(this);
            this.setInputsInline(true);
            if (opts.sortie) this.setOutput(true, opts.sortie);
            else if (opts.chapeau) this.setNextStatement(true, null);
            else { this.setPreviousStatement(true, null); this.setNextStatement(true, null); }
            this.setColour(COULEUR_IA);
            this.setTooltip(tooltip);
        } };
    }
    const typeIA = () => new Blockly.FieldDropdown(TYPES_IA);
    blocIA('ia_lorsque_reconnu', function () {
        this.appendDummyInput().appendField('lorsque l\'IA').appendField(typeIA(), 'TYPE').appendField('reconnaît')
            .appendField(new ChampClasseIA('classe'), 'CLASSE');
    }, 'Exécute les blocs placés dessous quand l\'IA (caméra ou micro, fenêtre IA) passe à cette classe. Choisissez la classe ' +
       'dans la liste ou « ✎ autre nom… » (accents et majuscules sans importance).', { chapeau: true });
    blocIA('ia_classe_est', function () {
        this.appendDummyInput().appendField('l\'IA').appendField(typeIA(), 'TYPE').appendField('reconnaît')
            .appendField(new ChampClasseIA('classe'), 'CLASSE');
    }, 'Vrai tant que la classe reconnue par l\'IA est celle-ci.', { sortie: 'Boolean' });
    blocIA('ia_derniere_classe', function () {
        this.appendDummyInput().appendField('classe reconnue par l\'IA').appendField(typeIA(), 'TYPE');
    }, 'Nom de la classe sans accents ni majuscules (« chat_noir »), ou texte vide si rien n\'est reconnu.', { sortie: 'String' });
    blocIA('ia_confiance', function () {
        this.appendDummyInput().appendField('confiance de l\'IA').appendField(typeIA(), 'TYPE').appendField('(%)');
    }, 'De 0 à 100 : certitude de la dernière classe reconnue.', { sortie: 'Number' });
    blocIA('ia_qr_lorsque_lu', function () {
        this.appendDummyInput().appendField('lorsqu\'un QR code est lu');
    }, 'Exécute les blocs placés dessous à chaque nouveau QR code ou code-barres lu par la caméra (fenêtre IA, onglet « QR code »).',
       { chapeau: true });
    blocIA('ia_qr_visible', function () {
        this.appendDummyInput().appendField('un QR code ou code-barres est lu');
    }, 'Vrai tant que la caméra voit un QR code ou un code-barres.', { sortie: 'Boolean' });
    blocIA('ia_qr_texte', function () {
        this.appendDummyInput().appendField('texte du code lu');
    }, 'Texte du dernier QR code ou code-barres lu, sans accents (texte vide si aucun).', { sortie: 'String' });
    blocIA('ia_camera', function () {
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([['allumer', '1'], ['éteindre', '0']]), 'ETAT').appendField('la caméra');
    }, 'Allume la caméra de l\'ordinateur et lance la reconnaissance de la fenêtre IA (objets, signes de la main ou positions ' +
       'des bras), ou l\'arrête. Avec le robot programmé, la console du robot doit être ouverte.');
    blocIA('ia_micro', function () {
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([['allumer', '1'], ['éteindre', '0']]), 'ETAT').appendField('le micro');
    }, 'Allume le micro de l\'ordinateur et lance la reconnaissance des sons de la fenêtre IA, ou l\'arrête. Avec le robot ' +
       'programmé, la console du robot doit être ouverte.');

    /** Lutins nommes par les blocs du programme : ce sont eux que la scene montre (scene.js). */
    function lutinsDuProgramme(ws) {
        const ids = [];
        ws.getAllBlocks(false).filter(b => b.type.startsWith('scene_') && !b.isInsertionMarker())
            .forEach(b => ['LUTIN', 'AUTRE', 'CIBLE'].forEach(c => { const v = b.getField(c) && b.getFieldValue(c); if (v) ids.push(v); }));
        return ids;
    }

    // Bloc « chapeau » : debut du programme. Forme arrondie posee dans init : la cle JSON « style: {hat} » de
    // Blockly 10 n'agit que sur le PREMIER bloc cree (jsonInit efface alors l'objet partage).
    const CHAPEAUX = ['mb_demarrage'].concat(CHAPEAUX_SCENE, CHAPEAUX_IA);
    for (const type of CHAPEAUX) {
        const init = Blockly.Blocks[type].init;
        Blockly.Blocks[type].init = function () { init.call(this); this.hat = 'cap'; };
    }

    // ==========================================
    // 2. GENERATEUR C++ ARDUINO (bibliotheque MeMCore)
    // ==========================================
    const A = new Blockly.Generator('Arduino');
    A.INDENT = '  ';
    // Priorites des operateurs C++ (petit = lie plus fort), sur le modele du generateur JavaScript de Blockly.
    Object.assign(A, { ORDER_ATOMIC: 0, ORDER_FUNCTION_CALL: 2, ORDER_UNARY: 3, ORDER_MULTIPLICATIVE: 5, ORDER_ADDITIVE: 6,
                       ORDER_RELATIONAL: 8, ORDER_EQUALITY: 9, ORDER_LOGICAL_AND: 13, ORDER_LOGICAL_OR: 14, ORDER_CONDITIONAL: 15,
                       ORDER_ASSIGNMENT: 16, ORDER_NONE: 99, ORDER_OVERRIDES: [] });
    const RESERVES = 'setup,loop,_loop,_delay,_roues,_chrono0,motor_9,motor_10,rgbled_7,buzzer,lightsensor_6,ir,Serial,String,' +
        'int,long,float,double,char,bool,boolean,void,byte,word,unsigned,signed,short,const,static,volatile,auto,return,if,else,for,while,do,' +
        'switch,case,default,break,continue,goto,true,false,HIGH,LOW,INPUT,OUTPUT,class,struct,new,delete,this,public,private,namespace,' +
        'delay,millis,micros,random,constrain,map,abs,min,max,pow,sqrt,round,floor,ceil,fmod,exp,log,log10,sin,cos,tan,analogRead,digitalRead,' +
        'digitalWrite,pinMode,M1,M2,PORT_1,PORT_2,PORT_3,PORT_4';
    A.addReservedWords(RESERVES);

    A.init = function (ws) {
        Object.getPrototypeOf(this).init.call(this, ws);
        this.definitions_ = Object.create(null);   // declarations globales (objets, variables, fonctions d'aide)
        this.setups_ = Object.create(null);        // lignes de setup() avant le programme
        this.boucle_ = Object.create(null);        // lignes de _loop() : taches de fond (telecommande)
        this.iaEvenements_ = [];                   // chapeaux IA : [genre, classe, fonction]
        if (!this.nameDB_) this.nameDB_ = new Blockly.Names(this.RESERVED_WORDS_);
        else this.nameDB_.reset();
        this.nameDB_.setVariableMap(ws.getVariableMap());
        this.nameDB_.populateVariables(ws);
        this.nameDB_.populateProcedures(ws);
    };
    A.scrub_ = function (b, code, seul) {
        const suite = b.nextConnection && b.nextConnection.targetBlock();
        return code + (suite && !seul ? this.blockToCode(suite) : '');
    };
    A.scrubNakedValue = (code) => code + ';\n';
    A.quote_ = (t) => '"' + String(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';

    const I = () => A.INDENT;
    const v = (b, nom, defaut, ordre) => A.valueToCode(b, nom, ordre === undefined ? A.ORDER_NONE : ordre) || (defaut === undefined ? '0' : defaut);
    const nomVarC = (b) => A.nameDB_.getName(b.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE);
    const estNombre = (code) => /^-?\d+(\.\d+)?$/.test(code);
    const rvb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const objet = (cle, ligne) => { A.definitions_[cle] = ligne; };
    const enSetup = (cle, ligne) => { A.setups_[cle] = ligne; };
    // Pourcentage -> commande moteur (-255 a 255). Nombre ecrit dans le bloc : calcul fait ici, le code reste lisible.
    const pwm = (code) => estNombre(code) ? String(Math.round(Math.max(-100, Math.min(100, Number(code))) * 2.55)) : '(' + code + ') * 2.55';
    const oppose = (code) => estNombre(code) ? String(-Number(code)) : '-(' + code + ')';

    function moteurs() {
        objet('a_moteurs', 'MeDCMotor motor_9(M1);   // moteur gauche, monté en miroir : son signe est inversé\nMeDCMotor motor_10(M2);  // moteur droit');
        objet('c_roues', '// Vitesse de chaque roue en % (-100 à 100) ; positif = la roue fait avancer le robot.\n' +
            'void _roues(float gauche, float droite) {\n' +
            '  motor_9.run(-constrain(gauche, -100, 100) * 2.55);\n' +
            '  motor_10.run(constrain(droite, -100, 100) * 2.55);\n}');
    }
    const ultrasons = (port) => { objet('a_ultrasons_' + port, 'MeUltrasonicSensor ultrasonic_' + port + '(PORT_' + port + ');'); return 'ultrasonic_' + port; };
    const suiveur = (port) => { objet('a_ligne_' + port, 'MeLineFollower linefollower_' + port + '(PORT_' + port + ');'); return 'linefollower_' + port; };
    const portRJ = (port) => { objet('a_port_' + port, 'MePort port_' + port + '(PORT_' + port + ');'); return 'port_' + port; };
    function leds() {
        objet('a_leds', 'MeRGBLed rgbled_7(7, 2);  // les 2 LED RGB de la carte');
        enSetup('leds', 'rgbled_7.setpin(13);');
    }
    const buzzer = () => objet('a_buzzer', 'MeBuzzer buzzer;');
    function chrono() { objet('b_chrono', 'double _chrono0 = 0;  // instant de la dernière remise à zéro du chronomètre (s)'); }

    const F = A.forBlock;
    F['mb_demarrage'] = () => '';   // le corps est place dans setup() par genererArduino
    // Blocs « Scène » : rien sur le robot (pas d'ecran) ; un commentaire le signale dans le code. Les chapeaux de la scene
    // ne sont jamais compiles (genererArduino ne garde que « quand le programme démarre »).
    for (const type of BLOCS_SCENE) {
        F[type] = CHAPEAUX_SCENE.includes(type) ? () => ''
            : type === 'scene_touche_bool' || type === 'scene_touche_pressee' ? () => ['false', A.ORDER_ATOMIC]
            : type === 'scene_valeur' ? () => ['0', A.ORDER_ATOMIC]
            : () => '// bloc Scène : simulation seulement (le robot n\'a pas d\'écran)\n';
    }

    F['mb_attendre'] = b => '_delay(' + v(b, 'S') + ');\n';
    F['mb_attendre_jusqua'] = b => 'while (!(' + v(b, 'COND', 'false') + ')) {\n' + I() + '_loop();\n}\n';
    F['mb_toujours'] = b => 'while (true) {\n' + A.statementToCode(b, 'DO') + I() + '_loop();\n}\n';

    const ROUES = { forward: (x) => [x, x], backward: (x) => [oppose(x), oppose(x)], turn_left: (x) => [oppose(x), x], turn_right: (x) => [x, oppose(x)] };
    F['mb_avancer_pendant'] = b => {
        moteurs();
        return '_roues(' + ROUES[b.getFieldValue('SENS')](v(b, 'V')).join(', ') + ');\n_delay(' + v(b, 'T') + ');\n_roues(0, 0);\n';
    };
    F['mb_mouvement'] = b => { moteurs(); return '_roues(' + ROUES[b.getFieldValue('SENS')](v(b, 'V')).join(', ') + ');\n'; };
    F['mb_roues'] = b => { moteurs(); return '_roues(' + v(b, 'G') + ', ' + v(b, 'D') + ');\n'; };
    F['mb_stop'] = () => { moteurs(); return '_roues(0, 0);\n'; };
    F['mb_moteur'] = b => {
        moteurs();
        return b.getFieldValue('PORT') === 'M1' ? 'motor_9.run(' + oppose(pwm(v(b, 'V'))) + ');\n' : 'motor_10.run(' + pwm(v(b, 'V')) + ');\n';
    };
    F['mb_moteur_stop'] = b => { moteurs(); return (b.getFieldValue('PORT') === 'M1' ? 'motor_9' : 'motor_10') + '.stop();\n'; };

    F['mb_distance'] = b => [ultrasons(b.getFieldValue('PORT')) + '.distanceCm()', A.ORDER_FUNCTION_CALL];
    F['mb_capteur_ligne'] = b => ['(' + suiveur(b.getFieldValue('PORT')) + '.readSensors() & ' + (b.getFieldValue('COTE') === 'gauche' ? '2' : '1') + ') == 0', A.ORDER_EQUALITY];
    F['mb_ligne_est'] = b => [suiveur(b.getFieldValue('PORT')) + '.readSensors() == ' + b.getFieldValue('ETAT'), A.ORDER_EQUALITY];
    F['mb_ligne_valeur'] = b => [suiveur(b.getFieldValue('PORT')) + '.readSensors()', A.ORDER_FUNCTION_CALL];
    F['mb_lumiere'] = () => { objet('a_lumiere', 'MeLightSensor lightsensor_6(6);  // capteur de lumière de la carte'); return ['lightsensor_6.read()', A.ORDER_FUNCTION_CALL]; };

    F['mb_bouton'] = () => ['analogRead(A7) < 10', A.ORDER_RELATIONAL];   // bouton de la carte sur A7 : 0 V quand il est appuye
    F['mb_ir'] = b => {
        objet('a_ir', 'MeIR ir;  // récepteur infrarouge de la carte');
        enSetup('ir', 'ir.begin();');
        A.boucle_['ir'] = 'ir.loop();';
        return ['ir.keyPressed(' + b.getFieldValue('TOUCHE') + ')', A.ORDER_FUNCTION_CALL];
    };
    F['mb_chrono'] = () => { chrono(); return ['(millis() / 1000.0 - _chrono0)', A.ORDER_ATOMIC]; };
    F['mb_chrono_raz'] = () => { chrono(); return '_chrono0 = millis() / 1000.0;\n'; };

    const ledCode = (id, r, g, bl) => { leds(); return 'rgbled_7.setColor(' + id + ', ' + r + ', ' + g + ', ' + bl + ');\nrgbled_7.show();\n'; };
    F['mb_led_couleur'] = b => ledCode(b.getFieldValue('LED'), ...rvb(b.getFieldValue('COULEUR')));
    F['mb_led_rvb'] = b => ledCode(b.getFieldValue('LED'), v(b, 'R'), v(b, 'V'), v(b, 'B'));
    F['mb_led_eteindre'] = b => ledCode(b.getFieldValue('LED'), 0, 0, 0);

    const ms = (code) => estNombre(code) ? String(Math.round(Number(code) * 1000)) : '(' + code + ') * 1000';
    F['mb_son_note'] = b => { buzzer(); return 'buzzer.tone(' + b.getFieldValue('NOTE') + ', ' + ms(b.getFieldValue('DUREE')) + ');\n'; };
    F['mb_son_frequence'] = b => { buzzer(); return 'buzzer.tone(' + v(b, 'F') + ', ' + ms(v(b, 'T')) + ');\n'; };

    F['mb_port_analogique'] = b => [portRJ(b.getFieldValue('PORT')) + '.aRead' + b.getFieldValue('BROCHE') + '()', A.ORDER_FUNCTION_CALL];
    F['mb_port_numerique'] = b => [portRJ(b.getFieldValue('PORT')) + '.dRead' + b.getFieldValue('BROCHE') + '()', A.ORDER_FUNCTION_CALL];
    F['mb_port_ecrire'] = b => portRJ(b.getFieldValue('PORT')) + '.dWrite' + b.getFieldValue('BROCHE') + '(' + b.getFieldValue('ETAT') + ');\n';

    F['mb_print'] = b => { enSetup('serie', 'Serial.begin(115200);'); return 'Serial.println(' + v(b, 'TEXTE', '""') + ');\n'; };
    // IA : les resultats arrivent par le cable USB (lignes « IA:<vision|son|qr>:<classe>:<confiance> », envoyees par la
    // fenetre IA tant que la console du robot est ouverte). _ia_traiter() les lit a chaque tour de _loop() ; un resultat
    // de plus de 1,5 s est oublie. Les chapeaux « lorsque l'IA reconnait » deviennent des fonctions appelees au changement.
    const GENRE_IA = { vision: 0, son: 1, qr: 2 };
    function piloteIA() {
        enSetup('serie', 'Serial.begin(115200);');
        A.boucle_['ia'] = '_ia_traiter();';
        objet('b_ia', '// IA : dernier resultat recu de l\'ordinateur pour vision (0), son (1) et QR code (2)\n' +
            'String _ia_dernier[3] = {"", "", ""};\nint _ia_proba[3] = {0, 0, 0};\nunsigned long _ia_vu[3] = {0, 0, 0};\n' +
            'String _ia_qr_texte = "";\nString _ia_tampon = "";\nbool _ia_occupe = false;\nvoid _ia_evenement(int genre, String classe);');
        objet('c_ia', '// Une ligne « IA:genre:classe:confiance » recue de l\'ordinateur.\n' +
            'void _ia_ligne(String l) {\n' +
            '  if (!l.startsWith("IA:")) return;\n' +
            '  int a = l.indexOf(\':\', 3);\n  if (a < 0) return;\n' +
            '  String g = l.substring(3, a);\n' +
            '  int genre = g == "vision" ? 0 : g == "son" ? 1 : g == "qr" ? 2 : -1;\n  if (genre < 0) return;\n' +
            '  int b = l.lastIndexOf(\':\');\n' +
            '  String classe = b > a ? l.substring(a + 1, b) : l.substring(a + 1);\n' +
            '  _ia_vu[genre] = millis();\n  _ia_proba[genre] = b > a ? l.substring(b + 1).toInt() : 100;\n' +
            '  if (classe == _ia_dernier[genre]) return;\n' +
            '  _ia_dernier[genre] = classe;\n' +
            '  if (genre == 2 && classe != "") _ia_qr_texte = classe;\n' +
            '  if (_ia_occupe || classe == "") return;   // un chapeau IA deja en cours n\'est pas relance\n' +
            '  _ia_occupe = true;\n  _ia_evenement(genre, classe);\n  _ia_occupe = false;\n}\n' +
            '// Lit le cable USB et oublie les resultats trop anciens (tache de fond).\n' +
            'void _ia_traiter() {\n' +
            '  while (Serial.available()) {\n' +
            '    char c = Serial.read();\n' +
            '    if (c == \'\\n\') { _ia_tampon.trim(); _ia_ligne(_ia_tampon); _ia_tampon = ""; }\n' +
            '    else if (_ia_tampon.length() < 80) _ia_tampon += c;\n  }\n' +
            '  for (int g = 0; g < 3; g++) {\n' +
            '    if (_ia_dernier[g] != "" && millis() - _ia_vu[g] > 1500) { _ia_dernier[g] = ""; _ia_proba[g] = 0; }\n  }\n}');
    }
    const slugC = (b) => window.slugIA(b.getFieldValue('CLASSE'));
    const chapeauIA = (b, genre, classe) => {
        piloteIA();
        const nom = '_ia_' + (genre === 'qr' ? 'qr_lu' : genre + '_' + classe) + '_' + (A.iaEvenements_.length + 1);
        const suite = b.getNextBlock();
        A.definitions_['f_' + nom] = 'void ' + nom + '() {\n' + (suite ? A.prefixLines(A.blockToCode(suite), I()) : '') + '}';
        A.iaEvenements_.push([genre, classe, nom]);
        return '';
    };
    F['ia_lorsque_reconnu'] = b => chapeauIA(b, b.getFieldValue('TYPE'), slugC(b));
    F['ia_qr_lorsque_lu'] = b => chapeauIA(b, 'qr', '');
    F['ia_classe_est'] = b => { piloteIA(); return ['(_ia_dernier[' + GENRE_IA[b.getFieldValue('TYPE')] + '] == ' + A.quote_(slugC(b)) + ')', A.ORDER_EQUALITY]; };
    F['ia_derniere_classe'] = b => { piloteIA(); return ['_ia_dernier[' + GENRE_IA[b.getFieldValue('TYPE')] + ']', A.ORDER_FUNCTION_CALL]; };
    F['ia_confiance'] = b => { piloteIA(); return ['_ia_proba[' + GENRE_IA[b.getFieldValue('TYPE')] + ']', A.ORDER_FUNCTION_CALL]; };
    F['ia_qr_visible'] = b => { piloteIA(); return ['(_ia_dernier[2] != "")', A.ORDER_EQUALITY]; };
    F['ia_qr_texte'] = b => { piloteIA(); return ['_ia_qr_texte', A.ORDER_ATOMIC]; };
    // La console du robot (televersement.js) lit « #IA|camera|1 » et demande a la fenetre IA d'allumer la camera.
    F['ia_camera'] = b => { piloteIA(); return 'Serial.println("#IA|camera|' + b.getFieldValue('ETAT') + '");\n'; };
    F['ia_micro'] = b => { piloteIA(); return 'Serial.println("#IA|micro|' + b.getFieldValue('ETAT') + '");\n'; };

    // --- blocs standard de Blockly ---
    F['controls_if'] = b => {
        let code = '', n = 0;
        do {
            code += (n ? ' else ' : '') + 'if (' + v(b, 'IF' + n, 'false') + ') {\n' + A.statementToCode(b, 'DO' + n) + '}';
            n++;
        } while (b.getInput('IF' + n));
        if (b.getInput('ELSE')) code += ' else {\n' + A.statementToCode(b, 'ELSE') + '}';
        return code + '\n';
    };
    F['controls_repeat_ext'] = b => {
        const i = A.nameDB_.getDistinctName('i', Blockly.Names.NameType.VARIABLE);
        return 'for (int ' + i + ' = 0; ' + i + ' < ' + v(b, 'TIMES', '0', A.ORDER_RELATIONAL) + '; ' + i + '++) {\n' + A.statementToCode(b, 'DO') + I() + '_loop();\n}\n';
    };
    F['controls_whileUntil'] = b => {
        const jusqua = b.getFieldValue('MODE') === 'UNTIL';
        const cond = v(b, 'BOOL', 'false', jusqua ? A.ORDER_UNARY : A.ORDER_NONE);
        return 'while (' + (jusqua ? '!' + cond : cond) + ') {\n' + A.statementToCode(b, 'DO') + I() + '_loop();\n}\n';
    };
    F['controls_for'] = b => {
        // Comme les blocs Blockly : bornes comprises, sens donne par les bornes, pas toujours positif.
        const x = nomVarC(b), de = v(b, 'FROM'), a = v(b, 'TO'), pas = v(b, 'BY', '1');
        if (estNombre(de) && estNombre(a) && estNombre(pas)) {
            const monte = Number(de) <= Number(a), p = Math.abs(Number(pas)) || 1;
            return 'for (' + x + ' = ' + de + '; ' + x + (monte ? ' <= ' : ' >= ') + a + '; ' + x + (monte ? ' += ' : ' -= ') + p + ') {\n' +
                A.statementToCode(b, 'DO') + I() + '_loop();\n}\n';
        }
        const s = A.nameDB_.getDistinctName(x + '_sens', Blockly.Names.NameType.VARIABLE);
        const fin = A.nameDB_.getDistinctName(x + '_fin', Blockly.Names.NameType.VARIABLE);
        const p = A.nameDB_.getDistinctName(x + '_pas', Blockly.Names.NameType.VARIABLE);
        return x + ' = ' + de + ';\n{\n' + I() + 'float ' + fin + ' = ' + a + ';\n' + I() + 'float ' + p + ' = fabs(' + pas + ');\n' +
            I() + 'float ' + s + ' = ' + x + ' <= ' + fin + ' ? 1 : -1;\n' +
            I() + 'for (; ' + s + ' > 0 ? ' + x + ' <= ' + fin + ' : ' + x + ' >= ' + fin + '; ' + x + ' += ' + s + ' * ' + p + ') {\n' +
            A.prefixLines(A.statementToCode(b, 'DO') + I() + '_loop();\n', I()) + I() + '}\n}\n';
    };
    F['controls_flow_statements'] = b => (b.getFieldValue('FLOW') === 'BREAK' ? 'break' : 'continue') + ';\n';

    const COMPARE = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
    F['logic_compare'] = b => {
        const op = b.getFieldValue('OP'), ordre = op === 'EQ' || op === 'NEQ' ? A.ORDER_EQUALITY : A.ORDER_RELATIONAL;
        return [v(b, 'A', '0', ordre) + ' ' + COMPARE[op] + ' ' + v(b, 'B', '0', ordre), ordre];
    };
    F['logic_operation'] = b => {
        const et = b.getFieldValue('OP') === 'AND', ordre = et ? A.ORDER_LOGICAL_AND : A.ORDER_LOGICAL_OR;
        return [v(b, 'A', 'false', ordre) + (et ? ' && ' : ' || ') + v(b, 'B', 'false', ordre), ordre];
    };
    F['logic_negate'] = b => ['!' + v(b, 'BOOL', 'false', A.ORDER_UNARY), A.ORDER_UNARY];
    F['logic_boolean'] = b => [b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false', A.ORDER_ATOMIC];

    F['math_number'] = b => { const n = Number(b.getFieldValue('NUM')); return [String(n), n < 0 ? A.ORDER_UNARY : A.ORDER_ATOMIC]; };
    F['math_arithmetic'] = b => {
        const op = b.getFieldValue('OP');
        if (op === 'POWER') return ['pow(' + v(b, 'A') + ', ' + v(b, 'B') + ')', A.ORDER_FUNCTION_CALL];
        const ordre = op === 'ADD' || op === 'MINUS' ? A.ORDER_ADDITIVE : A.ORDER_MULTIPLICATIVE;
        const g = v(b, 'A', '0', ordre);
        let d = v(b, 'B', '0', ordre - 0.5);   // a droite, meme priorite = parentheses (a - (b - c))
        if (op === 'DIVIDE' && /^-?\d+$/.test(d)) d += '.0';   // 7 / 2 = 3.5 (et non 3, division entiere du C++)
        return [g + ' ' + { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/' }[op] + ' ' + d, ordre];
    };
    const SIMPLE = { ROOT: 'sqrt', ABS: 'fabs', LN: 'log', LOG10: 'log10', EXP: 'exp' };
    F['math_single'] = b => {
        const op = b.getFieldValue('OP');
        if (op === 'NEG') return ['-' + v(b, 'NUM', '0', A.ORDER_UNARY), A.ORDER_UNARY];
        if (op === 'POW10') return ['pow(10, ' + v(b, 'NUM') + ')', A.ORDER_FUNCTION_CALL];
        return [SIMPLE[op] + '(' + v(b, 'NUM') + ')', A.ORDER_FUNCTION_CALL];
    };
    F['math_round'] = b => [{ ROUND: 'round', ROUNDUP: 'ceil', ROUNDDOWN: 'floor' }[b.getFieldValue('OP')] + '(' + v(b, 'NUM') + ')', A.ORDER_FUNCTION_CALL];
    F['math_modulo'] = b => ['fmod(' + v(b, 'DIVIDEND') + ', ' + v(b, 'DIVISOR', '1') + ')', A.ORDER_FUNCTION_CALL];
    F['math_random_int'] = b => ['random(' + v(b, 'FROM') + ', ' + v(b, 'TO', '0', A.ORDER_ADDITIVE) + ' + 1)', A.ORDER_FUNCTION_CALL];
    F['math_constrain'] = b => ['constrain(' + v(b, 'VALUE') + ', ' + v(b, 'LOW') + ', ' + v(b, 'HIGH') + ')', A.ORDER_FUNCTION_CALL];

    F['text'] = b => [A.quote_(b.getFieldValue('TEXT')), A.ORDER_ATOMIC];
    F['text_join'] = b => {
        const parties = [];
        for (let i = 0; b.getInput('ADD' + i); i++) parties.push('String(' + v(b, 'ADD' + i, '""') + ')');
        return [parties.length ? parties.join(' + ') : 'String("")', A.ORDER_ADDITIVE];
    };
    F['text_length'] = b => ['String(' + v(b, 'VALUE', '""') + ').length()', A.ORDER_FUNCTION_CALL];

    F['variables_get'] = b => [nomVarC(b), A.ORDER_ATOMIC];
    F['variables_set'] = b => nomVarC(b) + ' = ' + v(b, 'VALUE') + ';\n';
    F['math_change'] = b => nomVarC(b) + ' += ' + v(b, 'DELTA') + ';\n';

    // Fonctions : parametres et valeur de retour en nombres decimaux (float).
    function definitionC(b, avecRetour) {
        const nom = A.nameDB_.getName(b.getFieldValue('NAME'), Blockly.Names.NameType.PROCEDURE);
        const params = (b.arguments_ || []).map(p => 'float ' + A.nameDB_.getName(p, Blockly.Names.NameType.VARIABLE));
        let corps = A.statementToCode(b, 'STACK');
        if (avecRetour) corps += I() + 'return ' + v(b, 'RETURN') + ';\n';
        A.definitions_['f_' + nom] = (avecRetour ? 'float ' : 'void ') + nom + '(' + params.join(', ') + ') {\n' + corps + '}';
        return null;
    }
    F['procedures_defnoreturn'] = b => definitionC(b, false);
    F['procedures_defreturn'] = b => definitionC(b, true);
    const appelC = b => {
        const args = (b.arguments_ || []).map((_, i) => v(b, 'ARG' + i));
        return A.nameDB_.getName(b.getFieldValue('NAME'), Blockly.Names.NameType.PROCEDURE) + '(' + args.join(', ') + ')';
    };
    F['procedures_callnoreturn'] = b => appelC(b) + ';\n';
    F['procedures_callreturn'] = b => [appelC(b), A.ORDER_FUNCTION_CALL];
    F['procedures_ifreturn'] = b => 'if (' + v(b, 'CONDITION', 'false') + ') {\n' + I() + 'return' + (b.hasReturnValue_ ? ' ' + v(b, 'VALUE') : '') + ';\n}\n';

    /** Variables affectees a un texte : de type String ; toutes les autres sont des nombres decimaux (float). */
    function typesVariables(ws) {
        const textes = new Set();
        for (const b of ws.getAllBlocks(false)) {
            if (b.type !== 'variables_set') continue;
            const cible = b.getInputTargetBlock('VALUE');
            if (cible && ['text', 'text_join', 'ia_derniere_classe', 'ia_qr_texte'].includes(cible.type)) textes.add(b.getFieldValue('VAR'));
        }
        return textes;
    }

    /**
     * Programme Arduino complet : le chapeau « quand le programme démarre » devient setup() ; loop() ne fait que les
     * taches de fond. Un bloc pose seul n'est jamais execute (il est grise, voir app.js).
     */
    function genererArduino(ws) {
        A.init(ws);
        let corps = '';
        for (const b of ws.getTopBlocks(true)) {
            if (!b.isEnabled()) continue;
            if (b.type === 'mb_demarrage') { const suite = b.getNextBlock(); if (suite) corps += A.blockToCode(suite); }
            else if (b.type.startsWith('procedures_def')) A.blockToCode(b, true);   // la fonction va dans definitions_
            else if (CHAPEAUX_IA.includes(b.type)) A.blockToCode(b, true);           // chapeau IA : fonction dans definitions_
        }
        // Aiguillage des chapeaux IA : appele par _ia_ligne quand la classe change.
        if (A.definitions_['b_ia']) A.definitions_['c_iz_evenement'] = 'void _ia_evenement(int genre, String classe) {\n' +
            A.iaEvenements_.map(([g, c, nom]) => I() + 'if (genre == ' + GENRE_IA[g] + (g === 'qr' ? '' : ' && classe == ' + A.quote_(c)) + ') ' + nom + '();\n').join('') + '}';
        // Toutes les variables sont globales ; un parametre de fonction du meme nom masque simplement la globale.
        const textes = typesVariables(ws);
        const variables = ws.getVariableMap().getAllVariables().map(x => (textes.has(x.getId()) ? 'String ' : 'float ') +
            A.nameDB_.getName(x.getId(), Blockly.Names.NameType.VARIABLE) + (textes.has(x.getId()) ? ' = "";' : ' = 0;'));

        const defs = Object.keys(A.definitions_).sort();
        const objets = defs.filter(k => k.startsWith('a_') || k.startsWith('b_')).map(k => A.definitions_[k]);
        const aides = defs.filter(k => k.startsWith('c_')).map(k => A.definitions_[k]);
        const fonctions = defs.filter(k => k.startsWith('f_')).map(k => A.definitions_[k]);
        const boucle = Object.values(A.boucle_);
        const setup = Object.values(A.setups_);

        const morceaux = [
            '// Programme créé avec l\'éditeur mBot1 (Technologie Services)\n' +
            '#include <Arduino.h>\n#include <Wire.h>\n#include <SoftwareSerial.h>\n#include <MeMCore.h>',
        ];
        if (objets.length) morceaux.push(objets.join('\n'));
        if (variables.length) morceaux.push(variables.join('\n'));
        morceaux.push('// Tâches de fond, faites pendant chaque attente et à chaque tour de boucle.\nvoid _loop() {\n' +
            boucle.map(l => I() + l + '\n').join('') + '}');
        morceaux.push('// Attente en secondes, sans bloquer les tâches de fond (la télécommande reste lue).\n' +
            'void _delay(float secondes) {\n' + I() + 'unsigned long fin = millis() + secondes * 1000;\n' + I() + 'while (millis() < fin) _loop();\n}');
        morceaux.push(...aides, ...fonctions);
        morceaux.push('void setup() {\n' + setup.map(l => I() + l + '\n').join('') + A.prefixLines(corps, I()) + '}');
        morceaux.push('void loop() {\n' + I() + '_loop();\n}');
        return morceaux.join('\n\n') + '\n';
    }

    // ==========================================
    // 3. GENERATEUR « SIMU » (JavaScript asynchrone : simulateur ET mode direct)
    // ==========================================
    // Tout le code s'execute dans des fonctions async : chaque action du robot est attendue (await R.xxx()),
    // chaque tour de boucle cede la main (await R.pas()) pour que l'affichage et les capteurs avancent.
    // Les variables vivent dans V (V["nom"]) et les fonctions dans FN : aucun nom d'eleve ne devient un identifiant JS.
    // Toutes les valeurs sont entre parentheses : l'ordre de priorite n'a jamais a etre calcule (ordre 0).
    // Les capteurs sont lus avec await : en mode direct, chaque lecture est une question posee au robot par le cable.
    // L'objet R est fourni par simulateur.js (robot dessine) ou par direct.js (vrai robot pilote par le cable USB).
    const S = new Blockly.Generator('SIMU');
    S.INDENT = '  ';
    S.scrub_ = function (b, code, seul) {
        const suite = b.nextConnection && b.nextConnection.targetBlock();
        return code + (suite && !seul ? S.blockToCode(suite) : '');
    };
    const sv = (b, nom, defaut) => S.valueToCode(b, nom, 0) || (defaut === undefined ? '0' : defaut);
    const st = (b, nom) => S.statementToCode(b, nom);
    const nomVar = (b, champ) => JSON.stringify(b.getField(champ || 'VAR').getVariable().name);
    const r = (code) => ['(' + code + ')', 0];
    const q = (b, champ) => JSON.stringify(b.getFieldValue(champ));
    let compteur = 0;
    const G = S.forBlock;

    G['mb_demarrage'] = b => {
        const suite = b.getNextBlock();
        return 'R.sur("start", "", async () => {\n' + (suite ? S.prefixLines(S.blockToCode(suite), S.INDENT) : '') + '});\n';
    };

    G['mb_attendre'] = b => 'await R.attendre(' + sv(b, 'S') + ');\n';
    G['mb_attendre_jusqua'] = b => 'while (!R.vrai(' + sv(b, 'COND', 'false') + ')) await R.pas();\n';
    G['mb_toujours'] = b => 'while (true) {\n' + st(b, 'DO') + S.INDENT + 'await R.pas();\n}\n';

    G['mb_avancer_pendant'] = b => 'await R.bouger(' + q(b, 'SENS') + ', ' + sv(b, 'V') + ', ' + sv(b, 'T') + ');\n';
    G['mb_mouvement'] = b => 'await R.bouger(' + q(b, 'SENS') + ', ' + sv(b, 'V') + ', null);\n';
    G['mb_roues'] = b => 'R.roues(' + sv(b, 'G') + ', ' + sv(b, 'D') + ');\n';
    G['mb_stop'] = () => 'R.roues(0, 0);\n';
    G['mb_moteur'] = b => 'R.moteur(' + q(b, 'PORT') + ', ' + sv(b, 'V') + ');\n';
    G['mb_moteur_stop'] = b => 'R.moteur(' + q(b, 'PORT') + ', 0);\n';

    G['mb_distance'] = b => r('await R.distance(' + b.getFieldValue('PORT') + ')');
    G['mb_capteur_ligne'] = b => r('await R.capteurLigne(' + b.getFieldValue('PORT') + ', ' + q(b, 'COTE') + ')');
    G['mb_ligne_est'] = b => r('await R.ligne(' + b.getFieldValue('PORT') + ') === ' + b.getFieldValue('ETAT'));
    G['mb_ligne_valeur'] = b => r('await R.ligne(' + b.getFieldValue('PORT') + ')');
    G['mb_lumiere'] = () => r('await R.lumiere()');

    G['mb_bouton'] = () => r('await R.bouton()');
    G['mb_ir'] = b => r('await R.telecommande(' + b.getFieldValue('TOUCHE') + ')');
    G['mb_chrono'] = () => r('R.chrono()');
    G['mb_chrono_raz'] = () => 'R.razChrono();\n';

    G['mb_led_couleur'] = b => 'R.led(' + b.getFieldValue('LED') + ', ' + rvb(b.getFieldValue('COULEUR')).join(', ') + ');\n';
    G['mb_led_rvb'] = b => 'R.led(' + b.getFieldValue('LED') + ', ' + sv(b, 'R') + ', ' + sv(b, 'V') + ', ' + sv(b, 'B') + ');\n';
    G['mb_led_eteindre'] = b => 'R.led(' + b.getFieldValue('LED') + ', 0, 0, 0);\n';

    G['mb_son_note'] = b => 'await R.son(' + b.getFieldValue('NOTE') + ', ' + b.getFieldValue('DUREE') + ');\n';
    G['mb_son_frequence'] = b => 'await R.son(' + sv(b, 'F') + ', ' + sv(b, 'T') + ');\n';

    G['mb_port_analogique'] = b => r('await R.portAnalogique(' + b.getFieldValue('PORT') + ', ' + b.getFieldValue('BROCHE') + ')');
    G['mb_port_numerique'] = b => r('await R.portNumerique(' + b.getFieldValue('PORT') + ', ' + b.getFieldValue('BROCHE') + ')');
    G['mb_port_ecrire'] = b => 'R.portEcrire(' + b.getFieldValue('PORT') + ', ' + b.getFieldValue('BROCHE') + ', ' + (b.getFieldValue('ETAT') === 'HIGH' ? 1 : 0) + ');\n';

    G['mb_print'] = b => 'R.print(R.texte(' + sv(b, 'TEXTE', '""') + '));\n';

    // --- blocs standard de Blockly ---
    G['controls_if'] = b => {
        let code = '', n = 0;
        do {
            code += (n ? ' else ' : '') + 'if (R.vrai(' + sv(b, 'IF' + n, 'false') + ')) {\n' + st(b, 'DO' + n) + '}';
            n++;
        } while (b.getInput('IF' + n));
        if (b.getInput('ELSE')) code += ' else {\n' + st(b, 'ELSE') + '}';
        return code + '\n';
    };
    G['controls_repeat_ext'] = b => {
        const i = '_i' + (++compteur), n = '_n' + compteur;
        return 'for (let ' + i + ' = 0, ' + n + ' = Number(' + sv(b, 'TIMES') + '); ' + i + ' < ' + n + '; ' + i + '++) {\n' + st(b, 'DO') + S.INDENT + 'await R.pas();\n}\n';
    };
    G['controls_whileUntil'] = b => {
        const cond = sv(b, 'BOOL', 'false');
        return 'while (' + (b.getFieldValue('MODE') === 'UNTIL' ? '!R.vrai(' + cond + ')' : 'R.vrai(' + cond + ')') + ') {\n' + st(b, 'DO') + S.INDENT + 'await R.pas();\n}\n';
    };
    G['controls_for'] = b => {
        const x = 'V[' + nomVar(b) + ']', k = ++compteur;
        // Comme en C++ (genererArduino) : bornes comprises, pas toujours positif, sens donne par les bornes.
        // Bornes calculees une fois, avant la boucle (la variable V[...] ne peut pas etre declaree par « let »).
        return '{\nconst _de' + k + ' = Number(' + sv(b, 'FROM') + '), _a' + k + ' = Number(' + sv(b, 'TO') + '), _p' + k + ' = Math.abs(Number(' + sv(b, 'BY', '1') + ')) || 1, ' +
            '_s' + k + ' = _de' + k + ' <= _a' + k + ' ? 1 : -1;\n' +
            'for (' + x + ' = _de' + k + '; _s' + k + ' > 0 ? ' + x + ' <= _a' + k + ' : ' + x + ' >= _a' + k + '; ' +
            x + ' += _s' + k + ' * _p' + k + ') {\n' + st(b, 'DO') + S.INDENT + 'await R.pas();\n}\n}\n';
    };
    G['controls_flow_statements'] = b => (b.getFieldValue('FLOW') === 'BREAK' ? 'break' : 'continue') + ';\n';

    const COMPARE_JS = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
    G['logic_compare'] = b => r(sv(b, 'A') + ' ' + COMPARE_JS[b.getFieldValue('OP')] + ' ' + sv(b, 'B'));
    G['logic_operation'] = b => r('R.vrai(' + sv(b, 'A', 'false') + ') ' + (b.getFieldValue('OP') === 'AND' ? '&&' : '||') + ' R.vrai(' + sv(b, 'B', 'false') + ')');
    G['logic_negate'] = b => r('!R.vrai(' + sv(b, 'BOOL', 'false') + ')');
    G['logic_boolean'] = b => r(b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false');

    G['math_number'] = b => r(String(Number(b.getFieldValue('NUM'))));
    const ARITH = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '**' };
    G['math_arithmetic'] = b => r('Number(' + sv(b, 'A') + ') ' + ARITH[b.getFieldValue('OP')] + ' Number(' + sv(b, 'B') + ')');
    const SIMPLE_JS = { ROOT: 'Math.sqrt(x)', ABS: 'Math.abs(x)', NEG: '-(x)', LN: 'Math.log(x)', LOG10: 'Math.log10(x)', EXP: 'Math.exp(x)', POW10: '10 ** (x)' };
    G['math_single'] = b => r(SIMPLE_JS[b.getFieldValue('OP')].replace('x', sv(b, 'NUM')));
    G['math_round'] = b => r({ ROUND: 'Math.round', ROUNDUP: 'Math.ceil', ROUNDDOWN: 'Math.floor' }[b.getFieldValue('OP')] + '(' + sv(b, 'NUM') + ')');
    G['math_modulo'] = b => r('R.modulo(' + sv(b, 'DIVIDEND') + ', ' + sv(b, 'DIVISOR', '1') + ')');
    G['math_random_int'] = b => r('R.hasard(' + sv(b, 'FROM') + ', ' + sv(b, 'TO') + ')');
    G['math_constrain'] = b => r('Math.min(Math.max(' + sv(b, 'VALUE') + ', ' + sv(b, 'LOW') + '), ' + sv(b, 'HIGH') + ')');

    G['text'] = b => r(JSON.stringify(b.getFieldValue('TEXT')));
    G['text_join'] = b => {
        const parties = [];
        for (let i = 0; b.getInput('ADD' + i); i++) parties.push('R.texte(' + sv(b, 'ADD' + i, '""') + ')');
        return r(parties.length ? parties.join(' + ') : '""');
    };
    G['text_length'] = b => r('R.texte(' + sv(b, 'VALUE', '""') + ').length');

    G['variables_get'] = b => r('V[' + nomVar(b) + ']');
    G['variables_set'] = b => 'V[' + nomVar(b) + '] = ' + sv(b, 'VALUE') + ';\n';
    G['math_change'] = b => 'V[' + nomVar(b) + '] = Number(V[' + nomVar(b) + ']) + Number(' + sv(b, 'DELTA') + ');\n';

    // Fonctions : les parametres sont des variables (comme dans Blockly) sauvegardees puis restaurees a chaque appel.
    function definitionSimu(b, avecRetour) {
        const nom = JSON.stringify(b.getFieldValue('NAME'));
        const params = (b.arguments_ || []).map(p => JSON.stringify(p));
        const retour = avecRetour ? S.INDENT + S.INDENT + 'return ' + sv(b, 'RETURN', '0') + ';\n' : '';
        return 'FN[' + nom + '] = async (...args) => {\n' +
            S.INDENT + 'const _avant = [' + params.join(', ') + '].map(p => V[p]);\n' +
            S.INDENT + '[' + params.join(', ') + '].forEach((p, i) => { V[p] = args[i]; });\n' +
            S.INDENT + 'try {\n' + S.prefixLines(st(b, 'STACK'), S.INDENT) + retour + S.INDENT + '} finally {\n' +
            S.INDENT + S.INDENT + '[' + params.join(', ') + '].forEach((p, i) => { V[p] = _avant[i]; });\n' + S.INDENT + '}\n};\n';
    }
    G['procedures_defnoreturn'] = b => definitionSimu(b, false);
    G['procedures_defreturn'] = b => definitionSimu(b, true);
    const appelSimu = b => {
        const args = (b.arguments_ || []).map((_, i) => sv(b, 'ARG' + i, '0'));
        return 'await FN[' + JSON.stringify(b.getFieldValue('NAME')) + '](' + args.join(', ') + ')';
    };
    G['procedures_callnoreturn'] = b => appelSimu(b) + ';\n';
    G['procedures_callreturn'] = b => r(appelSimu(b));
    G['procedures_ifreturn'] = b => 'if (R.vrai(' + sv(b, 'CONDITION', 'false') + ')) return' + (b.hasReturnValue_ ? ' ' + sv(b, 'VALUE', '0') : '') + ';\n';

    // --- Scene a lutins (scene.js) : R.scene est le pilote de la scene, cree a chaque lancement.
    const lutinJs = b => 'R.scene.l(' + q(b, 'LUTIN') + ')';
    const nbr = (b, nom, defaut) => 'Number(' + sv(b, nom, defaut) + ')';
    G['scene_avancer'] = b => lutinJs(b) + '.avancer(' + nbr(b, 'N', '10') + ');\n';
    G['scene_tourner'] = b => lutinJs(b) + '.tourner(' + (b.getFieldValue('SENS') === '-1' ? '-' : '') + nbr(b, 'N', '15') + ');\n';
    G['scene_aller_xy'] = b => lutinJs(b) + '.aller(' + nbr(b, 'X', '0') + ', ' + nbr(b, 'Y', '0') + ');\n';
    G['scene_aller_vers'] = b => lutinJs(b) + '.allerVers(' + q(b, 'CIBLE') + ');\n';
    G['scene_glisser'] = b => 'await ' + lutinJs(b) + '.glisser(' + nbr(b, 'S', '1') + ', ' + nbr(b, 'X', '0') + ', ' + nbr(b, 'Y', '0') + ');\n';
    G['scene_orienter'] = b => lutinJs(b) + '.orienter(' + nbr(b, 'D', '90') + ');\n';
    G['scene_orienter_vers'] = b => lutinJs(b) + '.orienterVers(' + q(b, 'AUTRE') + ');\n';
    G['scene_ajouter_xy'] = b => lutinJs(b) + '.ajouter(' + q(b, 'AXE') + ', ' + nbr(b, 'N', '10') + ');\n';
    G['scene_mettre_xy'] = b => lutinJs(b) + '.mettre(' + q(b, 'AXE') + ', ' + nbr(b, 'N', '0') + ');\n';
    G['scene_rebondir'] = b => lutinJs(b) + '.rebondir();\n';
    G['scene_valeur'] = b => r('Math.round(' + lutinJs(b) + '.' + b.getFieldValue('VALEUR') + ')');
    G['scene_dire'] = b => lutinJs(b) + '.dire(R.texte(' + sv(b, 'TEXTE', '""') + '), ' + q(b, 'MODE') + ');\n';
    G['scene_dire_duree'] = b => 'await ' + lutinJs(b) + '.direPendant(R.texte(' + sv(b, 'TEXTE', '""') + '), ' + q(b, 'MODE') + ', ' + nbr(b, 'S', '2') + ');\n';
    G['scene_costume'] = b => lutinJs(b) + '.changerCostume(' + Number(b.getFieldValue('COSTUME')) + ');\n';
    G['scene_fond'] = b => 'R.scene.fond(' + q(b, 'FOND') + ');\n';
    G['scene_taille_ajouter'] = b => lutinJs(b) + '.ajouterTaille(' + nbr(b, 'N', '10') + ');\n';
    G['scene_taille_mettre'] = b => lutinJs(b) + '.reglerTaille(' + nbr(b, 'N', '100') + ');\n';
    G['scene_montrer'] = b => lutinJs(b) + '.montrer(' + (b.getFieldValue('ACTION') === 'true') + ');\n';
    const chapeauSimu = (b, cle) => {
        const suite = b.getNextBlock();
        return 'R.sur("scene", ' + JSON.stringify(cle) + ', async () => {\n' + (suite ? S.prefixLines(S.blockToCode(suite), S.INDENT) : '') + '});\n';
    };
    G['scene_quand_clic'] = b => chapeauSimu(b, 'clic_' + b.getFieldValue('LUTIN'));
    G['scene_quand_touche'] = b => chapeauSimu(b, 'touche_' + b.getFieldValue('TOUCHE'));
    G['scene_quand_contact'] = b => chapeauSimu(b, 'contact_' + b.getFieldValue('LUTIN') + '_' + b.getFieldValue('AUTRE'));

    // IA : pilote R.ia (ia_mbot1.js), le meme en simulation et en mode direct.
    const chapeauIASimu = (b, cle) => {
        const suite = b.getNextBlock();
        return 'R.sur("ia", ' + JSON.stringify(cle) + ', async () => {\n' + (suite ? S.prefixLines(S.blockToCode(suite), S.INDENT) : '') + '});\n';
    };
    const slugS = b => JSON.stringify(window.slugIA(b.getFieldValue('CLASSE')));
    G['ia_lorsque_reconnu'] = b => chapeauIASimu(b, b.getFieldValue('TYPE') + ':' + window.slugIA(b.getFieldValue('CLASSE')));
    G['ia_qr_lorsque_lu'] = b => chapeauIASimu(b, 'qr');
    G['ia_classe_est'] = b => r('R.ia.est(' + q(b, 'TYPE') + ', ' + slugS(b) + ')');
    G['ia_derniere_classe'] = b => r('R.ia.classe(' + q(b, 'TYPE') + ')');
    G['ia_confiance'] = b => r('R.ia.confiance(' + q(b, 'TYPE') + ')');
    G['ia_qr_visible'] = () => r('R.ia.qrVu()');
    G['ia_qr_texte'] = () => r('R.ia.qrTexte()');
    G['ia_camera'] = b => 'await R.ia.capteur("camera", ' + (b.getFieldValue('ETAT') === '1') + ');\n';
    G['ia_micro'] = b => 'await R.ia.capteur("micro", ' + (b.getFieldValue('ETAT') === '1') + ');\n';
    G['scene_touche_bool'] = b => r(lutinJs(b) + '.touche(' + q(b, 'AUTRE') + ')');
    G['scene_touche_pressee'] = b => r('R.scene.touche(' + q(b, 'TOUCHE') + ')');

    /** Programme du simulateur / mode direct : fonctions d'abord (le chapeau peut les appeler des le demarrage). */
    function genererSimu(ws) {
        S.init(ws);
        compteur = 0;
        const fonctions = [], chapeaux = [];
        for (const b of ws.getTopBlocks(true)) {
            if (!b.isEnabled()) continue;
            if (CHAPEAUX.includes(b.type)) chapeaux.push(S.blockToCode(b, true));
            else if (b.type.startsWith('procedures_def')) fonctions.push(S.blockToCode(b, true));
        }
        // Variables a 0 au depart, comme en C++ (float x = 0) : « ajouter 1 a compteur » marche sans initialisation.
        const init = ws.getVariableMap().getAllVariables().map(x => 'V[' + JSON.stringify(x.name) + '] = 0;\n').join('');
        return init + fonctions.join('') + chapeaux.join('');
    }

    window.BLOCS_MBOT1 = { CHAPEAUX, CHAPEAUX_SCENE, BLOCS_SCENE, CHAPEAUX_IA, BLOCS_IA, COULEUR_IA, lutinsDuProgramme, genererArduino, genererSimu, Arduino: A };
})();
