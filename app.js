// app.js — editeur mBot1 : espace de blocs, boite a outils, themes, fichiers, code C++, console, aide.
// Meme ergonomie que les editeurs micro:bit (blockly_ts_mode_classe) et mBot2 (blocky_ts_mbot2) : blocs de la couleur
// de la puce de leur categorie, titres de groupe avec trait de separation, themes clair / sombre / contraste eleve / saisons.

(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const { genererArduino, genererSimu, CHAPEAUX, Arduino, lutinsDuProgramme } = window.BLOCS_MBOT1;

    // ==========================================
    // 1. CONSOLE
    // ==========================================
    const sortie = $('console-sortie');
    window.consoleAjouterLigne = function (texte, classe) {
        const ligne = document.createElement('div');
        if (classe) ligne.className = classe;
        ligne.textContent = texte;
        sortie.appendChild(ligne);
        while (sortie.childNodes.length > 500) sortie.removeChild(sortie.firstChild);
        sortie.scrollTop = sortie.scrollHeight;
    };
    $('btn-console-effacer').addEventListener('click', () => { sortie.textContent = ''; });

    // ==========================================
    // 2. BOITE A OUTILS ET COULEURS
    // ==========================================
    // Une couleur par categorie, utilisee a la fois par la puce et par TOUS ses blocs. Aucune couleur en double.
    // Harmonisation avec l'editeur micro:bit (EasyBloc, dec. 2026, comme le mBot2) : memes noms, couleurs et ordre pour les
    // categories communes ; les categories propres au mBot1 prennent la couleur de leur equivalent micro:bit (Capteurs =
    // Capteurs, Carte et telecommande = Entrees/Sorties, Son = Actionneurs (Audio), Deplacements = Servos, Moteurs = Cartes
    // d'extension, Evenements = Radio comme le mBot2) ; LED (comme le mBot2), Ports RJ25 et Ordinateur ont leur propre couleur.
    // Couleurs foncees : texte blanc des blocs a 4,5:1 au moins.
    const PALETTE_CATEGORIES = {
        'Événements': '#336C93',
        'Boucles': '#BD4500',
        'Logique': '#936D0A',
        'Temps': '#2242A9',
        'Déplacements': '#356D48',
        'Moteurs': '#5C5C1E',
        'Capteurs': '#00727A',
        'Carte et télécommande': '#3D4B62',
        'LED': '#9C1E7A',
        'Son': '#7B2E2E',
        'Ports RJ25': '#6B7280',
        'Ordinateur': '#607610',
        'IA': '#607610',               // reconnaissance d'images et de sons (ia_mbot1.js), vert olive du micro:bit
        'Scène': '#2563EB',            // extension « Scène » (scene.js), comme l'editeur Maqueen
        'Variables': '#A10D6E',
        'Maths': '#6A244E',
        'Texte': '#6D4415',
        'Fonctions': '#5F2BD4',
    };
    const BLOCS_PALETTE_SUPPLEMENTAIRES = {
        'Variables': ['variables_get', 'variables_set', 'math_change'],
        'Fonctions': ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_callnoreturn', 'procedures_callreturn', 'procedures_ifreturn'],
    };
    // Texte fonce sur les blocs clairs (blanc a moins de 3:1, seuil WCAG), comme dans les editeurs micro:bit.
    (function texteSombreSurBlocsClairs() {
        const lum = hex => {
            const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
            return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        };
        const claires = Object.values(PALETTE_CATEGORIES).filter(h => 1.05 / (lum(h) + 0.05) < 3);
        if (!claires.length) return;
        const style = document.createElement('style');
        style.textContent = claires.map(h => ':root:not([data-contrast="high"]) g:has(> path.blocklyPath[fill="' + h + '" i]) > g > text.blocklyText:not(.blocklyDropdownText)')
            .join(',\n') + ' { fill: #1a1a1a; }';
        document.head.appendChild(style);
    })();

    const nb = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
    const txt = (t) => ({ shadow: { type: 'text', fields: { TEXT: t } } });
    const bloc = (type, inputs, extra) => Object.assign({ kind: 'block', type }, inputs ? { inputs } : {}, extra || {});
    const titre = (texte, premier) => premier ? { kind: 'label', text: texte } : { kind: 'label', text: texte, 'web-class': 'groupe-flyout' };

    const TOOLBOX = {
        kind: 'categoryToolbox',
        contents: [
            { kind: 'category', name: 'Événements', contents: [
                titre('Début du programme', true),
                bloc('mb_demarrage'),
            ] },
            // « Controle » decoupe comme le micro:bit : Boucles, Logique (conditions comprises), Temps.
            { kind: 'category', name: 'Boucles', contents: [
                titre('Répéter', true),
                bloc('mb_toujours'), bloc('controls_repeat_ext'), bloc('controls_whileUntil'),   // vides, comme EasyBloc R4 WiFi
                bloc('controls_for'),
                titre('Sortir de la boucle'), bloc('controls_flow_statements'),
            ] },
            { kind: 'category', name: 'Logique', contents: [
                titre('Conditions', true),
                bloc('controls_if'), bloc('controls_if', null, { extraState: { hasElse: true } }),
                titre('Comparer et combiner'),
                bloc('logic_compare', { B: nb(0) }), bloc('logic_operation'), bloc('logic_negate'), bloc('logic_boolean'),
            ] },
            { kind: 'category', name: 'Temps', contents: [
                titre('Attendre', true),
                bloc('mb_attendre', { S: nb(1) }), bloc('mb_attendre_jusqua'),
                titre('Chronomètre'),
                bloc('mb_chrono'), bloc('mb_chrono_raz'),
            ] },
            { kind: 'category', name: 'Déplacements', contents: [
                titre('Pendant une durée', true),
                bloc('mb_avancer_pendant', { V: nb(50), T: nb(1) }),
                titre('Sans fin'),
                bloc('mb_mouvement', { V: nb(50) }), bloc('mb_roues', { G: nb(50), D: nb(50) }), bloc('mb_stop'),
            ] },
            { kind: 'category', name: 'Moteurs', contents: [
                titre('Moteurs M1 et M2', true),
                bloc('mb_moteur', { V: nb(50) }), bloc('mb_moteur_stop'),
            ] },
            { kind: 'category', name: 'Capteurs', contents: [
                titre('Ultrasons', true),
                bloc('mb_distance'),
                bloc('logic_compare', { A: { block: { type: 'mb_distance' } }, B: nb(20) }, { fields: { OP: 'LT' } }),
                titre('Suiveur de ligne'),
                bloc('mb_capteur_ligne'), bloc('mb_ligne_est'), bloc('mb_ligne_valeur'),
                titre('Lumière'),
                bloc('mb_lumiere'),
            ] },
            { kind: 'category', name: 'Carte et télécommande', contents: [
                titre('Bouton de la carte', true),
                bloc('mb_bouton'),
                titre('Télécommande infrarouge'),
                bloc('mb_ir'),
            ] },
            { kind: 'category', name: 'LED', contents: [
                titre('LED de la carte', true),
                bloc('mb_led_couleur'), bloc('mb_led_rvb', { R: nb(255), V: nb(0), B: nb(0) }), bloc('mb_led_eteindre'),
            ] },
            { kind: 'category', name: 'Son', contents: [
                titre('Buzzer de la carte', true),
                bloc('mb_son_note'), bloc('mb_son_frequence', { F: nb(440), T: nb(0.5) }),
            ] },
            { kind: 'category', name: 'Ports RJ25', contents: [
                titre('Lire une broche', true),
                bloc('mb_port_analogique'), bloc('mb_port_numerique'),
                titre('Écrire sur une broche'),
                bloc('mb_port_ecrire'),
            ] },
            { kind: 'category', name: 'Ordinateur', contents: [
                titre('Console (câble USB)', true),
                bloc('mb_print', { TEXTE: txt('mesure') }),
                bloc('mb_print', { TEXTE: { block: { type: 'text_join', inputs: { ADD0: txt('distance : '), ADD1: { block: { type: 'mb_distance' } } } } } }),
            ] },
            // IA (dec. 2026, reprise d'EasyBloc micro:bit) : la fenetre IA reconnait, les blocs recoivent le nom de la classe.
            { kind: 'category', name: 'IA', contents: [
                { kind: 'button', text: 'Ouvrir la fenêtre IA', callbackKey: 'MB_OUVRIR_IA', 'web-class': 'eb-creer' },
                titre('Reconnaissance (caméra, micro)'),
                bloc('ia_lorsque_reconnu'), bloc('ia_classe_est'), bloc('ia_derniere_classe'), bloc('ia_confiance'),
                titre('Caméra et micro de l\'ordinateur'),
                bloc('ia_camera'), bloc('ia_micro'),
                titre('QR codes et codes-barres'),
                bloc('ia_qr_lorsque_lu'), bloc('ia_qr_visible'), bloc('ia_qr_texte'),
            ] },
            // Extension « Scène » (Fichier > Extensions) : retiree de la colonne tant qu'elle n'est pas cochee.
            { kind: 'category', name: 'Scène', contents: [
                titre('Mouvement', true),
                bloc('scene_avancer', { N: nb(10) }), bloc('scene_tourner', { N: nb(15) }), bloc('scene_aller_vers'),
                bloc('scene_aller_xy', { X: nb(0), Y: nb(0) }), bloc('scene_glisser', { S: nb(1), X: nb(0), Y: nb(0) }),
                bloc('scene_orienter', { D: nb(90) }), bloc('scene_orienter_vers'),
                bloc('scene_ajouter_xy', { N: nb(10) }), bloc('scene_mettre_xy', { N: nb(0) }), bloc('scene_rebondir'),
                titre('Apparence'),
                bloc('scene_dire_duree', { TEXTE: txt('Bonjour !'), S: nb(2) }), bloc('scene_dire', { TEXTE: txt('Bonjour !') }),
                bloc('scene_costume'), bloc('scene_fond'),
                bloc('scene_taille_ajouter', { N: nb(10) }), bloc('scene_taille_mettre', { N: nb(100) }), bloc('scene_montrer'),
                titre('Événements de la scène'),
                bloc('scene_quand_clic'), bloc('scene_quand_touche'), bloc('scene_quand_contact'),
                titre('Capteurs de la scène'),
                bloc('scene_touche_bool'), bloc('scene_touche_pressee'), bloc('scene_valeur'),
            ] },
            { kind: 'category', name: 'Variables', custom: 'VARIABLE' },
            { kind: 'category', name: 'Maths', contents: [
                bloc('math_number'), bloc('math_arithmetic', { A: nb(1), B: nb(1) }),
                bloc('math_random_int', { FROM: nb(1), TO: nb(10) }), bloc('math_round', { NUM: nb(3.1) }),
                bloc('math_single', { NUM: nb(9) }), bloc('math_modulo', { DIVIDEND: nb(10), DIVISOR: nb(3) }),
                bloc('math_constrain', { VALUE: nb(50), LOW: nb(0), HIGH: nb(100) }),
            ] },
            { kind: 'category', name: 'Texte', contents: [
                bloc('text'), bloc('text_join'), bloc('text_length', { VALUE: txt('mBot1') }),
            ] },
            { kind: 'category', name: 'Fonctions', custom: 'PROCEDURE' },
        ],
    };

    function appliquerPalette(toolbox) {
        const parType = {};
        // Un bloc general montre aussi dans une categorie du robot (« distance < 20 » dans Capteurs) garde la couleur de sa
        // categorie d'origine (Logique) : les categories generales sont traitees d'abord, ou qu'elles soient dans la colonne
        // (depuis l'harmonisation avec le micro:bit, Logique est au-dessus des categories du robot).
        const GENERALES = ['Boucles', 'Logique', 'Temps', 'Variables', 'Maths', 'Texte', 'Fonctions'];
        const categories = toolbox.contents.filter(c => c.kind === 'category');
        for (const cat of categories.filter(c => GENERALES.includes(c.name)).concat(categories.filter(c => !GENERALES.includes(c.name)))) {
            const couleur = PALETTE_CATEGORIES[cat.name];
            cat.colour = couleur;
            for (const type of BLOCS_PALETTE_SUPPLEMENTAIRES[cat.name] || []) parType[type] = parType[type] || couleur;
            for (const e of cat.contents || []) if (e.kind === 'block' && !parType[e.type]) parType[e.type] = couleur;
        }
        for (const [type, couleur] of Object.entries(parType)) {
            const def = Blockly.Blocks[type];
            if (!def || def.__palette) continue;
            const init = def.init;
            def.init = function () { init.apply(this, arguments); this.setColour(couleur); };
            def.__palette = true;
        }
        return toolbox;
    }

    // ==========================================
    // 3. THEMES BLOCKLY
    // ==========================================
    const POLICE_BLOCS = { family: 'sans-serif', weight: 'normal', size: 11 };
    const theme = (nom, base, styles) => Blockly.Theme.defineTheme(nom, { base, fontStyle: POLICE_BLOCS, componentStyles: styles });
    const THEME_SOMBRE = theme('sombreMbot1', Blockly.Themes.Classic, {
        workspaceBackgroundColour: '#1e1f23', toolboxBackgroundColour: '#141517', toolboxForegroundColour: '#dddddd',
        flyoutBackgroundColour: '#2a2c31', flyoutForegroundColour: '#b5b8bf', flyoutOpacity: 1, scrollbarColour: '#5a5e66',
        insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.3, cursorColour: '#ffffff' });
    const THEME_SOMBRE_ELEVE = theme('sombreEleveMbot1', Blockly.Themes.Classic, {
        workspaceBackgroundColour: '#000000', toolboxBackgroundColour: '#000000', toolboxForegroundColour: '#ffffff',
        flyoutBackgroundColour: '#000000', flyoutForegroundColour: '#ffffff', flyoutOpacity: 1, scrollbarColour: '#ffffff',
        insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.5, cursorColour: '#ffffff' });
    const THEME_CLAIR_ELEVE = theme('clairEleveMbot1', Blockly.Themes.Classic, {
        workspaceBackgroundColour: '#ffffff', toolboxBackgroundColour: '#ffffff', toolboxForegroundColour: '#000000',
        flyoutBackgroundColour: '#ffffff', flyoutForegroundColour: '#000000', flyoutOpacity: 1, scrollbarColour: '#000000',
        insertionMarkerColour: '#000000', insertionMarkerOpacity: 0.3, cursorColour: '#000000' });
    const THEME_CLAIR = theme('clairMbot1', Blockly.Themes.Classic, {
        workspaceBackgroundColour: '#f2f2ef', toolboxBackgroundColour: '#1a1b1c', toolboxForegroundColour: '#dddddd',   // gris doux ; colonne comme le micro:bit
        flyoutBackgroundColour: '#dcdcd7', flyoutForegroundColour: '#555555', flyoutOpacity: 1 });
    const THEMES_SAISON = {
        halloween: theme('halloweenMbot1', THEME_SOMBRE, { workspaceBackgroundColour: '#141414', toolboxBackgroundColour: '#0f0d12', flyoutBackgroundColour: '#1f1a24', scrollbarColour: '#6b4a80' }),
        noel: theme('noelMbot1', THEME_SOMBRE, { workspaceBackgroundColour: '#0d1b2a', toolboxBackgroundColour: '#08131f', flyoutBackgroundColour: '#13263a', scrollbarColour: '#4a6a8a' }),
        salon: theme('salonMbot1', THEME_SOMBRE, { workspaceBackgroundColour: '#12163a', toolboxBackgroundColour: '#0c1030', flyoutBackgroundColour: '#171c47', scrollbarColour: '#4b5bb0' }),
    };
    // Sombre par defaut : fonds de la charte Educatech, colonne des categories comme le micro:bit (#1a1b1c).
    const THEME_DEFAUT = theme('defautMbot1', THEMES_SAISON.salon, { toolboxBackgroundColour: '#1a1b1c' });
    const racine = document.documentElement;
    function themeCourant() {
        const clair = racine.dataset.theme === 'light', eleve = racine.dataset.contrast === 'high';
        if (clair) return eleve ? THEME_CLAIR_ELEVE : THEME_CLAIR;
        // Sombre sans theme de saison : charte Educatech (comme l'editeur micro:bit, 31 oct. 2026), comme le salon.
        return eleve ? THEME_SOMBRE_ELEVE : (racine.dataset.saison ? (THEMES_SAISON[racine.dataset.saison] || THEME_SOMBRE) : THEME_DEFAUT);
    }

    // ==========================================
    // 4. ESPACE DE TRAVAIL
    // ==========================================
    // Tiroir de blocs (colonne des categories) : taille fixe, quel que soit le zoom de la zone de programmation
    // (demande de l'utilisateur, nov. 2026). Par defaut, Blockly lui donne l'echelle de l'espace de travail.
    Blockly.Flyout.prototype.getFlyoutScale = function () { return 1; };

    // Extension « Scène » : colonne avec ou sans la categorie « Scène » (choix garde par le navigateur).
    const CLE_EXT_SCENE = 'mbot1_ext_scene';
    let sceneActive = false;
    try { sceneActive = localStorage.getItem(CLE_EXT_SCENE) === '1'; } catch (e) { /* navigation privee */ }
    const TOOLBOX_COMPLET = appliquerPalette(TOOLBOX);
    const TOOLBOX_BASE = Object.assign({}, TOOLBOX_COMPLET, { contents: TOOLBOX_COMPLET.contents.filter(c => c.name !== 'Scène') });

    const ws = Blockly.inject('blocklyDiv', {
        media: 'lib/blockly/media/', renderer: 'geras',
        toolbox: sceneActive ? TOOLBOX_COMPLET : TOOLBOX_BASE,
        theme: themeCourant(),
        zoom: { controls: true, wheel: true, pinch: true, startScale: 0.95, minScale: 0.3, maxScale: 3, scaleSpeed: 1.2 },
        move: { scrollbars: true, drag: true, wheel: false },
        grid: { spacing: 20, length: 3, colour: '#e8e8e8', snap: true },
        trashcan: true,
        collapse: false,   // « Réduire le bloc » retiré du clic droit, comme EasyBloc R4 WiFi
        maxInstances: { mb_demarrage: 1 },
    });
    window.workspace = ws;

    // ---------- Harmonisation avec EasyBloc R4 WiFi (dec. 2026), charte de l'editeur mBot conservee ----------
    // Bouton « Recentrer » (cible sous les boutons de zoom) : le zoom s'ajuste pour que tout le programme remplisse la
    // partie visible (30 px de marge, echelle bornee par le zoom), puis le centre, a droite de la colonne de blocs ouverte.
    ws.scrollCenter = function () {
        if (!this.getTopBlocks(false).length) return;
        const boite = this.getBlocksBoundingBox();
        const vue = this.getMetricsManager().getViewMetrics();
        const volet = this.getFlyout();
        let largeurVolet = (volet && volet.isVisible()) ? volet.getWidth() : 0;
        if (largeurVolet > vue.width * 0.6) largeurVolet = 0;
        const MARGE = 30;
        const largeur = Math.max(1, boite.right - boite.left), hauteur = Math.max(1, boite.bottom - boite.top);
        const z = this.options.zoomOptions || {};
        let echelle = Math.min((vue.width - largeurVolet - 2 * MARGE) / largeur, (vue.height - 2 * MARGE) / hauteur);
        echelle = Math.max(z.minScale || 0.3, Math.min(z.maxScale || 3, echelle));
        if (Math.abs(echelle - this.scale) > 0.001) this.setScale(echelle);
        const cx = (boite.left + boite.right) / 2 * this.scale;
        const cy = (boite.top + boite.bottom) / 2 * this.scale;
        this.scroll(largeurVolet + (vue.width - largeurVolet) / 2 - cx, vue.height / 2 - cy);
    };

    // Menu du clic droit de la R4 : Expliquer ce bloc · Dupliquer ce bloc (seul) · Dupliquer ce bloc et les n blocs en
    // dessous · Ajouter / modifier un commentaire · Retirer le commentaire · Désactiver / Activer ce bloc · Supprimer.
    (function menuClicDroitR4() {
        const registre = Blockly.ContextMenuRegistry.registry, BLOC = Blockly.ContextMenuRegistry.ScopeType.BLOCK;
        ['blockDuplicate', 'blockComment', 'blockHelp'].forEach(id => { try { registre.unregister(id); } catch (e) { /* deja absent */ } });
        Blockly.Msg.CONTROLS_FLOW_STATEMENTS_OPERATOR_BREAK = 'sortir de la boucle';
        Blockly.Msg.CONTROLS_FLOW_STATEMENTS_OPERATOR_CONTINUE = "passer à l'itération suivante";
        Blockly.Msg.DISABLE_BLOCK = 'Désactiver ce bloc';
        Blockly.Msg.ENABLE_BLOCK = 'Activer ce bloc';
        function dupliquer(bloc, avecLaSuite) {
            const etat = Blockly.serialization.blocks.save(bloc, { addCoordinates: false, addNextBlocks: avecLaSuite, saveIds: false });
            const pos = bloc.getRelativeToSurfaceXY();
            etat.x = pos.x + 40; etat.y = pos.y + 40;
            Blockly.Events.setGroup(true);
            let copie = null;
            try { copie = Blockly.serialization.blocks.append(etat, bloc.workspace); } finally { Blockly.Events.setGroup(false); }
            if (copie && copie.select) copie.select();
        }
        const blocsDessous = bloc => { let n = 0; for (let b = bloc.getNextBlock(); b; b = b.getNextBlock()) n++; return n; };
        registre.register({
            id: 'dupliquerSeul', scopeType: BLOC, weight: 1,
            displayText: s => (s.block && s.block.getNextBlock() ? 'Dupliquer ce bloc seul' : 'Dupliquer ce bloc'),
            preconditionFn: s => (s.block.isDuplicatable() ? 'enabled' : 'hidden'),
            callback: s => dupliquer(s.block, false),
        });
        registre.register({
            id: 'dupliquerSuite', scopeType: BLOC, weight: 1.5,
            displayText: s => { const n = blocsDessous(s.block);
                return n > 1 ? 'Dupliquer ce bloc et les ' + n + ' blocs en dessous' : 'Dupliquer ce bloc et celui en dessous'; },
            preconditionFn: s => (s.block.isDuplicatable() && s.block.getNextBlock() ? 'enabled' : 'hidden'),
            callback: s => dupliquer(s.block, true),
        });
        const commentable = b => b.isEditable() && !b.isInFlyout && !!(b.workspace.options && b.workspace.options.comments);
        const aUnCommentaire = b => b.getCommentText() !== null && b.getCommentText() !== undefined;
        registre.register({
            id: 'commentaireAjouterModifier', scopeType: BLOC, weight: -99,
            displayText: s => (aUnCommentaire(s.block) ? 'Modifier le commentaire' : 'Ajouter un commentaire'),
            preconditionFn: s => (commentable(s.block) ? 'enabled' : 'hidden'),
            callback: s => {
                const b = s.block;
                if (!aUnCommentaire(b)) b.setCommentText('');
                const icone = b.getIcon && b.getIcon(Blockly.icons.IconType.COMMENT);
                if (icone && icone.setBubbleVisible) icone.setBubbleVisible(true);
            },
        });
        registre.register({
            id: 'commentaireRetirer', scopeType: BLOC, weight: -98,
            displayText: () => 'Retirer le commentaire',
            preconditionFn: s => (commentable(s.block) && aUnCommentaire(s.block) ? 'enabled' : 'hidden'),
            callback: s => s.block.setCommentText(null),
        });
    })();

    // Variables et Fonctions : en haut de la colonne, un bouton « ＋ Créer une variable » / « ＋ Créer une fonction »
    // (fond blanc, bord et texte de la couleur de la categorie, voir index.html) et une courte phrase d'aide ; dessous,
    // les blocs de Blockly. « Créer une fonction » demande un nom puis pose un bloc « pour <nom> » vide en haut a gauche
    // de la partie visible du programme (le bloc « pour faire quelque chose » quitte donc la colonne).
    (function boutonsCreerR4() {
        const enJson = defs => { try { return Blockly.utils.toolbox.convertFlyoutDefToJsonArray(defs); } catch (e) { return []; } };
        ws.registerButtonCallback('MB_OUVRIR_IA', () => { if (window.ouvrirPanneauIA) window.ouvrirPanneauIA(); });
        ws.registerButtonCallback('EB_CREER_VARIABLE', () => Blockly.Variables.createVariableButtonHandler(ws));
        ws.registerButtonCallback('EB_CREER_FONCTION', () => {
            Blockly.dialog.prompt('Nom de la nouvelle fonction :', '', nom => {
                nom = String(nom || '').trim();
                if (!nom) return;
                const vue = ws.getMetricsManager().getViewMetrics(true);
                const b = Blockly.serialization.blocks.append({ type: 'procedures_defnoreturn', fields: { NAME: nom } }, ws);
                b.moveTo(new Blockly.utils.Coordinate(vue.left + 40 / ws.scale, vue.top + 40 / ws.scale));
                b.select();
            });
        });
        ws.registerToolboxCategoryCallback('VARIABLE', w => [
            { kind: 'button', text: '＋ Créer une variable', callbackKey: 'EB_CREER_VARIABLE', 'web-class': 'eb-creer eb-creer-variable' },
            { kind: 'label', text: 'Une variable garde une valeur (un nombre, un texte…).', 'web-class': 'eb-creer-aide' },
        ].concat(enJson(Blockly.Variables.flyoutCategory(w)).filter(d => String(d.kind).toUpperCase() !== 'BUTTON')));
        ws.registerToolboxCategoryCallback('PROCEDURE', w => [
            { kind: 'button', text: '＋ Créer une fonction', callbackKey: 'EB_CREER_FONCTION', 'web-class': 'eb-creer eb-creer-fonction' },
            { kind: 'label', text: 'Une fonction regroupe des blocs sous un nom.', 'web-class': 'eb-creer-aide' },
        ].concat(enJson(Blockly.Procedures.flyoutCategory(w)).filter(d => d.type !== 'procedures_defnoreturn')));
    })();

    // Colonne de blocs : « Boucles » ouverte au demarrage, pour voir tout de suite des blocs ; elle recouvre le
    // programme et se referme d'un clic hors du programme (simulation, console, bandeau). Blockly la referme deja au clic
    // sur le fond, sur la categorie ouverte et pendant le glisser d'un bloc.
    (function colonneDeBlocsR4() {
        const boite = ws.getToolbox && ws.getToolbox();
        const volet = boite && boite.getFlyout && boite.getFlyout();
        if (!boite || !volet) return;
        setTimeout(() => {
            const controle = boite.getToolboxItems().find(i => i.getName && i.getName() === 'Boucles');
            if (controle && !boite.getSelectedItem()) boite.setSelectedItem(controle);
        }, 300);
        document.addEventListener('pointerdown', e => {
            if (!volet.isVisible() || !boite.getSelectedItem()) return;
            const t = e.target;
            if (t.closest && (t.closest('.blocklyToolbox') || t.closest('.blocklyFlyout') || t.closest('#blocklyDiv')
                || t.closest('.blocklyWidgetDiv') || t.closest('.blocklyDropDownDiv') || t.closest('#tuto-bulle'))) return;
            boite.clearSelection();
        }, true);
    })();
    new MutationObserver(() => ws.setTheme(themeCourant()))
        .observe(racine, { attributes: true, attributeFilter: ['data-theme', 'data-contrast', 'data-saison'] });
    if (window.ResizeObserver) new ResizeObserver(() => Blockly.svgResize(ws)).observe($('blocklyDiv'));

    // Trait au-dessus des titres de groupe du tiroir (titres « groupe-flyout »).
    const tiroir = ws.getToolbox() && ws.getToolbox().getFlyout();
    if (tiroir) {
        const afficher = tiroir.show.bind(tiroir);
        tiroir.show = function (contenu) {
            afficher(contenu);
            const largeur = tiroir.getWidth ? tiroir.getWidth() : 0;
            tiroir.getWorkspace().getCanvas().querySelectorAll('.groupe-flyout').forEach(t => {
                if (t.querySelector('.trait-groupe-flyout')) return;
                const m = t.transform.baseVal.consolidate(), x = m ? m.matrix.e : 0;
                t.insertBefore(Blockly.utils.dom.createSvgElement('line', { class: 'trait-groupe-flyout', x1: 0, y1: -12, x2: Math.max(40, largeur - 2 * x), y2: -12 }, null), t.firstChild);
            });
        };
    }

    // Un bloc pose hors du programme ne s'execute jamais : il est grise (meme regle que les editeurs micro:bit).
    const estRacine = b => CHAPEAUX.includes(b.type) || b.type.startsWith('procedures_def');
    // Seul le bloc du haut d'une pile orpheline est grise (ses enfants le sont par heritage) ; un bloc grise
    // automatiquement (__griseAuto) redevient actif des qu'il est accroche sous le debut du programme ou une fonction.
    const ORPHELIN = 'EB_HORS_PROGRAMME';   // raison du grisage automatique (Blockly 12 : setDisabledReason)
    function griserOrphelins() {
        for (const b of ws.getAllBlocks(false)) {
            const haut = b.getRootBlock();
            if (b === haut && !estRacine(b)) {
                if (b.isEnabled()) { b.setDisabledReason(true, ORPHELIN); b.__griseAuto = true; }
            } else if (b.__griseAuto) {
                b.setDisabledReason(false, ORPHELIN); b.setDisabledReason(false, Blockly.constants.MANUALLY_DISABLED); b.__griseAuto = false;
            }
        }
    }

    // ==========================================
    // 5. CODE C++
    // ==========================================
    const MOTS_CLES = /\b(void|int|long|unsigned|float|double|bool|char|String|if|else|for|while|do|return|break|continue|true|false|HIGH|LOW)\b/g;
    function colorer(code) {
        const echapper = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return code.split('\n').map(ligne => {
            if (/^\s*#/.test(ligne)) return '<span class="deco">' + echapper(ligne) + '</span>';
            const i = ligne.search(/\/\/(?=(?:[^"]|"(?:[^"\\]|\\.)*")*$)/);
            const corps = i >= 0 ? ligne.slice(0, i) : ligne, com = i >= 0 ? ligne.slice(i) : '';
            const morceaux = corps.split(/("(?:[^"\\]|\\.)*")/);
            const html = morceaux.map((m, k) => k % 2 ? '<span class="str">' + echapper(m) + '</span>'
                : echapper(m).replace(MOTS_CLES, '<span class="kw">$1</span>').replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="num">$1</span>')).join('');
            return html + (com ? '<span class="com">' + echapper(com) + '</span>' : '');
        }).join('\n');
    }
    let codeArduino = '';
    window.codeArduinoCourant = () => codeArduino;
    function majCode() {
        try { codeArduino = genererArduino(ws); } catch (e) { codeArduino = '// Erreur de génération : ' + e.message + '\n'; console.error(e); }
        $('code-display').innerHTML = colorer(codeArduino);
    }
    $('btn-copier-code').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(codeArduino); window.consoleAjouterLigne('Code C++ copié dans le presse-papiers.', 'info'); }
        catch (e) { window.consoleAjouterLigne('Copie impossible : sélectionnez le code à la main.', 'err'); }
    });

    // ==========================================
    // 6. SAUVEGARDE : fichier .ino (code + blocs) et sauvegarde automatique
    // ==========================================
    // Le fichier .ino est un vrai programme Arduino (on peut l'ouvrir dans l'IDE Arduino avec la bibliotheque Makeblock) ;
    // les blocs y sont ajoutes en derniere ligne, dans un commentaire, pour pouvoir les retrouver a l'ouverture.
    const MARQUE = '// blocs-mbot1:';
    const CLE_AUTO = 'mbot1_espace_v1';
    const enBase64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
    const deBase64 = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
    const nomProgramme = () => ($('nom-fichier').value.trim() || 'mon_programme').replace(/[\\/:*?"<>|]/g, '_');

    function enregistrer() {
        majCode();
        // « Ma piste » (dalles) est enregistree avec le programme quand c'est la piste choisie
        const etat = JSON.stringify({ nom: nomProgramme(), blocs: Blockly.serialization.workspaces.save(ws), piste: window.Simulateur.exporterPiste(),
                                      extensions: sceneActive ? ['scene'] : [],
                                      ia: window.iaImmediat ? window.iaImmediat.annexePy() : '' });
        const contenu = codeArduino + '\n' + MARQUE + enBase64(etat) + '\n';
        const lien = document.createElement('a');
        lien.href = URL.createObjectURL(new Blob([contenu], { type: 'text/plain;charset=utf-8' }));
        lien.download = nomProgramme() + '.ino';
        document.body.appendChild(lien); lien.click(); lien.remove();
        setTimeout(() => URL.revokeObjectURL(lien.href), 2000);
        window.consoleAjouterLigne('Programme enregistré : ' + lien.download + ' (dossier Téléchargements).', 'ok');
    }
    function chargerEtat(etat) {
        Blockly.Events.disable();
        try { ws.clear(); Blockly.serialization.workspaces.load(etat.blocs, ws); }
        finally { Blockly.Events.enable(); }
        for (const b of ws.getAllBlocks(false)) if (!b.isEnabled()) b.__griseAuto = true;   // grises par l'editeur avant l'enregistrement
        if (etat.nom) $('nom-fichier').value = etat.nom;
        if (etat.piste) window.Simulateur.importerPiste(etat.piste);
        if (etat.ia && window.iaImmediat) window.iaImmediat.lireAnnexePy(etat.ia);   // apprentissage de la fenetre IA
        // Programme avec l'extension « Scène » (ou des blocs « Scène ») : elle est activee pour qu'ils restent dans la colonne.
        if (!sceneActive && ((etat.extensions || []).includes('scene') || aDesBlocsScene())) activerScene(true);
        majScene();
        griserOrphelins(); majCode(); sauverAuto();
        const cadre = ws.getBlocksBoundingBox(), z = ws.getScale();   // coin haut gauche du programme visible, pres de la boite a outils
        ws.scroll(20 - cadre.left * z, 20 - cadre.top * z);
    }
    function ouvrir(fichier) {
        const lecteur = new FileReader();
        lecteur.onload = () => {
            const ligne = String(lecteur.result).split('\n').find(l => l.startsWith(MARQUE));
            if (!ligne) {
                window.consoleAjouterLigne('« ' + fichier.name + ' » ne contient pas de blocs : seuls les fichiers enregistrés par cet éditeur peuvent être rouverts en blocs.', 'err');
                return;
            }
            try {
                chargerEtat(JSON.parse(deBase64(ligne.slice(MARQUE.length).trim())));
                $('nom-fichier').value = $('nom-fichier').value || fichier.name.replace(/\.ino$/i, '');
                window.consoleAjouterLigne('Programme ouvert : ' + fichier.name, 'ok');
            } catch (e) { window.consoleAjouterLigne('Fichier illisible : ' + e.message, 'err'); }
        };
        lecteur.readAsText(fichier, 'utf-8');
    }
    let minuterieAuto = null;
    function sauverAuto() {
        clearTimeout(minuterieAuto);
        minuterieAuto = setTimeout(() => {
            try { localStorage.setItem(CLE_AUTO, JSON.stringify({ nom: nomProgramme(), blocs: Blockly.serialization.workspaces.save(ws) })); }
            catch (e) { /* navigation privee ou stockage plein : pas de sauvegarde automatique */ }
        }, 400);
    }

    // ==========================================
    // 7. EXEMPLES ET ESPACE DE DEPART
    // ==========================================
    const n = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
    const chaine = (...blocs) => { for (let i = blocs.length - 2; i >= 0; i--) blocs[i].next = { block: blocs[i + 1] }; return blocs[0]; };
    const B = (type, fields, inputs, extraState) => Object.assign({ type }, fields ? { fields } : {}, inputs ? { inputs } : {}, extraState ? { extraState } : {});
    const depart = (...suite) => ({ blocks: { languageVersion: 0, blocks: [Object.assign(B('mb_demarrage'), { x: 40, y: 40 }, suite.length ? { next: { block: chaine(...suite) } } : {})] } });
    const toujours = (contenu) => B('mb_toujours', null, { DO: { block: contenu } });
    const EXEMPLES = {
        vide: { nom: 'mon_programme', piste: null, blocs: depart(B('mb_led_couleur', { LED: '0', COULEUR: '#00ff00' })) },
        // Pas d'encodeur sur le mBot1 : les virages se reglent par la duree (0,33 s a 50 % ≈ un quart de tour dans le simulateur).
        carre: { nom: 'carre', piste: 'libre', blocs: depart(
            B('controls_repeat_ext', null, { TIMES: n(4), DO: { block: chaine(
                B('mb_avancer_pendant', { SENS: 'forward' }, { V: n(50), T: n(1) }),
                B('mb_avancer_pendant', { SENS: 'turn_right' }, { V: n(50), T: n(0.33) })) } }),
            B('mb_son_note', { NOTE: '523', DUREE: '0.5' })) },
        obstacle: { nom: 'eviter_obstacles', piste: 'obstacles', blocs: depart(
            toujours(B('controls_if', null, {
                IF0: { block: B('logic_compare', { OP: 'LT' }, { A: { block: B('mb_distance', { PORT: '3' }) }, B: n(20) }) },
                DO0: { block: chaine(B('mb_led_couleur', { LED: '0', COULEUR: '#ff0000' }),
                    B('mb_avancer_pendant', { SENS: 'turn_right' }, { V: n(50), T: n(0.4) })) },
                ELSE: { block: chaine(B('mb_led_couleur', { LED: '0', COULEUR: '#00ff00' }),
                    B('mb_mouvement', { SENS: 'forward' }, { V: n(50) })) },
            }, { hasElse: true }))) },
        ligne: { nom: 'suivre_ligne', piste: 'ovale', blocs: depart(
            toujours(B('controls_if', null, {
                IF0: { block: B('mb_ligne_est', { ETAT: '0', PORT: '2' }) },
                DO0: { block: B('mb_roues', null, { G: n(40), D: n(40) }) },
                IF1: { block: B('mb_ligne_est', { ETAT: '1', PORT: '2' }) },
                DO1: { block: B('mb_roues', null, { G: n(5), D: n(40) }) },
                IF2: { block: B('mb_ligne_est', { ETAT: '2', PORT: '2' }) },
                DO2: { block: B('mb_roues', null, { G: n(40), D: n(5) }) },
                ELSE: { block: B('mb_roues', null, { G: n(-30), D: n(-30) }) },
            }, { elseIfCount: 2, hasElse: true }))) },
        lumieres: { nom: 'lumieres_et_sons', piste: null, blocs: depart(
            B('mb_led_couleur', { LED: '1', COULEUR: '#ff0000' }), B('mb_led_couleur', { LED: '2', COULEUR: '#0066ff' }),
            B('mb_son_note', { NOTE: '262', DUREE: '0.25' }), B('mb_son_note', { NOTE: '330', DUREE: '0.25' }), B('mb_son_note', { NOTE: '392', DUREE: '0.5' }),
            toujours(chaine(
                B('mb_attendre_jusqua', null, { COND: { block: B('mb_bouton') } }),
                B('mb_led_rvb', { LED: '0' }, { R: { block: B('math_random_int', null, { FROM: n(0), TO: n(255) }) },
                    V: { block: B('math_random_int', null, { FROM: n(0), TO: n(255) }) }, B: { block: B('math_random_int', null, { FROM: n(0), TO: n(255) }) } }),
                B('mb_son_frequence', null, { F: n(880), T: n(0.1) }),
                B('mb_attendre_jusqua', null, { COND: { block: B('logic_negate', null, { BOOL: { block: B('mb_bouton') } }) } })))) },
        telecommande: { nom: 'telecommande', piste: 'libre', blocs: depart(
            toujours(B('controls_if', null, {
                IF0: { block: B('mb_ir', { TOUCHE: '64' }) }, DO0: { block: B('mb_mouvement', { SENS: 'forward' }, { V: n(60) }) },
                IF1: { block: B('mb_ir', { TOUCHE: '25' }) }, DO1: { block: B('mb_mouvement', { SENS: 'backward' }, { V: n(60) }) },
                IF2: { block: B('mb_ir', { TOUCHE: '7' }) }, DO2: { block: B('mb_mouvement', { SENS: 'turn_left' }, { V: n(40) }) },
                IF3: { block: B('mb_ir', { TOUCHE: '9' }) }, DO3: { block: B('mb_mouvement', { SENS: 'turn_right' }, { V: n(40) }) },
                ELSE: { block: B('mb_stop') },
            }, { elseIfCount: 3, hasElse: true }))) },
    };

    function chargerExemple(cle) {
        const ex = EXEMPLES[cle];
        chargerEtat({ nom: ex.nom, blocs: ex.blocs });
        if (ex.piste) { $('choix-piste').value = ex.piste; window.Simulateur.chargerPiste(ex.piste); }
    }

    // ==========================================
    // 8. MENUS, BOUTONS DU BANDEAU, PANNEAUX
    // ==========================================
    document.querySelectorAll('[data-menu]').forEach(bouton => {
        const panneau = $(bouton.dataset.menu);
        bouton.addEventListener('click', e => {
            e.stopPropagation();
            const ouvert = panneau.classList.contains('open');
            document.querySelectorAll('.tb-dropdown-menu.open').forEach(p => p.classList.remove('open'));
            if (!ouvert) panneau.classList.add('open');
        });
        panneau.addEventListener('click', e => { if (e.target.closest('button')) panneau.classList.remove('open'); });
    });
    document.addEventListener('click', () => document.querySelectorAll('.tb-dropdown-menu.open').forEach(p => p.classList.remove('open')));

    $('fichier-nouveau').addEventListener('click', () => {
        if (ws.getAllBlocks(false).length > 1 && !confirm('Effacer le programme actuel et en commencer un nouveau ?')) return;
        chargerExemple('vide');
    });
    $('fichier-ouvrir').addEventListener('click', () => $('fichier-entree').click());
    $('fichier-entree').addEventListener('change', e => { if (e.target.files[0]) ouvrir(e.target.files[0]); e.target.value = ''; });
    $('fichier-enregistrer').addEventListener('click', enregistrer);
    document.querySelectorAll('[data-exemple]').forEach(b => b.addEventListener('click', () => {
        if (ws.getAllBlocks(false).length > 1 && !confirm('Remplacer le programme actuel par l\'exemple « ' + b.textContent + ' » ?')) return;
        chargerExemple(b.dataset.exemple);
    }));
    $('nom-fichier').addEventListener('input', sauverAuto);
    $('btn-annuler').addEventListener('click', () => ws.undo(false));
    $('btn-refaire').addEventListener('click', () => ws.undo(true));

    function basculer(idBouton, idPanneau, cle) {
        const bouton = $(idBouton), panneau = $(idPanneau);
        const appliquer = (visible) => {
            panneau.classList.toggle('replie', !visible);
            bouton.classList.toggle('inactif', !visible);
            try { localStorage.setItem(cle, visible ? '1' : '0'); } catch (e) { /* navigation privee */ }
            Blockly.svgResize(ws);
        };
        let visible = !panneau.classList.contains('replie');
        try { const m = localStorage.getItem(cle); if (m !== null) visible = m === '1'; } catch (e) { /* defaut */ }
        appliquer(visible);
        bouton.addEventListener('click', () => appliquer(panneau.classList.contains('replie')));
    }
    basculer('btn-vue-simu', 'simulator-container', 'mbot1_vue_simu');

    // Separateur glissant (comme les simulateurs micro:bit et mBot2) : la simulation prend une largeur fixe en pixels,
    // memorisee ; la zone de blocs garde toujours au moins 260 px. La piste et la carte suivent la largeur du panneau.
    (function separateurSimulation() {
        const poignee = $('simulateur-redimensionneur'), panneau = $('simulator-container');
        const CLE = 'mbot1_largeur_simu';
        const borner = (l) => {
            const autres = ($('code-container').classList.contains('replie') ? 0 : $('code-container').getBoundingClientRect().width) + poignee.offsetWidth;
            return Math.max(250, Math.min($('main-container').clientWidth - 260 - autres, l));
        };
        const fixer = (l) => { panneau.style.width = Math.round(borner(l)) + 'px'; Blockly.svgResize(ws); };
        try { const l = parseFloat(localStorage.getItem(CLE)); if (l > 0) fixer(l); } catch (e) { /* navigation privee */ }
        let depart = null;
        poignee.addEventListener('pointerdown', (e) => {
            depart = { x: e.clientX, largeur: panneau.getBoundingClientRect().width };
            poignee.setPointerCapture(e.pointerId);
            poignee.classList.add('actif');
            document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
            e.preventDefault();
        });
        poignee.addEventListener('pointermove', (e) => { if (depart) fixer(depart.largeur - (e.clientX - depart.x)); });   // vers la gauche = plus large
        const lacher = () => {
            if (!depart) return;
            depart = null;
            poignee.classList.remove('actif');
            document.body.style.cursor = ''; document.body.style.userSelect = '';
            try { localStorage.setItem(CLE, String(parseFloat(panneau.style.width))); } catch (e) { /* navigation privee */ }
        };
        poignee.addEventListener('pointerup', lacher);
        poignee.addEventListener('pointercancel', lacher);
        poignee.addEventListener('dblclick', () => {   // double-clic : largeur d'origine
            panneau.style.width = ''; Blockly.svgResize(ws);
            try { localStorage.removeItem(CLE); } catch (e) { /* navigation privee */ }
        });
        window.addEventListener('resize', () => { if (panneau.style.width) fixer(parseFloat(panneau.style.width)); });
    })();
    basculer('btn-vue-code', 'code-container', 'mbot1_vue_code');
    basculer('btn-vue-console', 'console-panneau', 'mbot1_vue_console');

    // ---------- Extension « Scène » (scene.js) : Fichier > Extensions, onglets Piste / Scène ----------
    // L'onglet « Scène » montre la scene a lutins a la place de la piste ; la carte et la telecommande restent dessous.
    const CLE_VUE_SIMU = 'mbot1_vue_simu';
    function aDesBlocsScene() { return ws.getAllBlocks(false).some(b => b.type.startsWith('scene_')); }
    function majScene() { if (window.EB_scene) window.EB_scene.majLutinsUtilises(lutinsDuProgramme(ws)); }
    function choisirVue(vue) {
        const scene = vue === 'scene' && sceneActive;
        $('vue-piste').hidden = scene;
        $('scene-cadre').hidden = !scene;
        [['onglet-piste', !scene], ['onglet-scene', scene]].forEach(([id, oui]) => {
            $(id).setAttribute('aria-selected', String(oui));
            $(id).tabIndex = oui ? 0 : -1;
        });
        if (scene && window.EB_scene) window.EB_scene.redessiner();
        try { localStorage.setItem(CLE_VUE_SIMU, scene ? 'scene' : 'piste'); } catch (e) { /* navigation privee */ }
    }
    function activerScene(oui, vue) {
        sceneActive = oui;
        try { localStorage.setItem(CLE_EXT_SCENE, oui ? '1' : '0'); } catch (e) { /* navigation privee */ }
        ws.updateToolbox(oui ? TOOLBOX_COMPLET : TOOLBOX_BASE);
        $('ext-scene').setAttribute('aria-checked', String(oui));
        $('ext-scene').classList.toggle('choisi', oui);
        $('onglets-simu').hidden = !oui;
        choisirVue(oui ? (vue || 'scene') : 'piste');
    }
    $('ext-scene').addEventListener('click', () => {
        if (sceneActive && aDesBlocsScene()) {
            window.consoleAjouterLigne('Le programme contient des blocs « Scène » : retirez-les avant de désactiver l\'extension.', 'err');
            return;
        }
        activerScene(!sceneActive);
        window.consoleAjouterLigne(sceneActive
            ? 'Extension « Scène » activée : catégorie « Scène » dans la colonne de blocs, onglet « Scène » dans la simulation.'
            : 'Extension « Scène » désactivée.', 'info');
    });
    $('onglet-piste').addEventListener('click', () => choisirVue('piste'));
    $('onglet-scene').addEventListener('click', () => choisirVue('scene'));
    $('onglets-simu').addEventListener('keydown', e => {   // fleches, Debut et Fin : comme des onglets
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const vue = e.key === 'Home' ? 'piste' : e.key === 'End' ? 'scene' : ($('onglet-scene').getAttribute('aria-selected') === 'true' ? 'piste' : 'scene');
        choisirVue(vue);
        $(vue === 'scene' ? 'onglet-scene' : 'onglet-piste').focus();
    });
    (function () {
        let vue = 'piste';
        try { vue = localStorage.getItem(CLE_VUE_SIMU) || 'piste'; } catch (e) { /* defaut */ }
        activerScene(sceneActive, vue);
    })();

    // Lancer / arreter la simulation
    const lancer = $('tb-lancer');
    function majLancer() {
        const enCours = window.Simulateur.enCours();
        lancer.classList.toggle('running', enCours);
        $('tb-lancer-label').textContent = enCours ? 'Arrêter' : 'Lancer la simulation';
        $('tb-lancer-icone').innerHTML = enCours ? '<rect x="5" y="5" width="14" height="14" rx="1"/>' : '<polygon points="5,3 19,12 5,21"/>';
    }
    lancer.addEventListener('click', () => {
        if (window.Simulateur.enCours()) window.Simulateur.arreter();
        else {
            if ($('simulator-container').classList.contains('replie')) $('btn-vue-simu').click();
            window.Simulateur.lancer(genererSimu(ws));
        }
        majLancer();
    });
    // Clic sur un lutin ou touche du clavier, programme arrete : s'il attend cet evenement (« quand le lutin est
    // cliqué »...), la simulation se lance, comme dans Scratch.
    if (window.EB_scene) window.EB_scene.auRepos = ev => {
        if (window.Simulateur.enCours() || (window.ModeDirect && window.ModeDirect.enCours())) return;
        const code = genererSimu(ws);
        if (!code.includes('R.sur("scene", ' + JSON.stringify(ev))) return;
        window.Simulateur.lancer(code);
        majLancer();
    };

    // ==========================================
    // 9. AIDE
    // ==========================================
    let exempleAffiche = null;
    function ouvrirAide(titre, html, exemple) {
        $('aide-titre').textContent = titre;
        $('aide-titre').title = titre;
        $('aide-contenu').innerHTML = html;
        exempleAffiche = exemple || null;
        $('aide-exemple').hidden = !exemple;
        // Programme deja present : choix entre le remplacer par l'exemple et y ajouter l'exemple ; zone vide : un seul bouton.
        const vide = ws.getTopBlocks(false).length === 0;
        $('aide-inserer').hidden = !exemple;
        $('aide-inserer').textContent = vide ? "Insérer l'exemple" : 'Ajouter à mon programme';
        $('aide-remplacer').hidden = !exemple || vide;
        if (exemple) {
            $('aide-exemple-titre').textContent = 'Exemple : ' + exemple.titre;
            $('aide-exemple-desc').textContent = exemple.texte;
            $('aide-exemple-code').textContent = codeExemple(exemple);
            $('aide-exemple-details').open = false;
        }
        $('aide-bloc').classList.add('ouvert');
        if (exemple) afficherExempleEnBlocs(exemple);   // apres l'ouverture : Blockly mesure son conteneur, qui doit etre visible
        $('aide-fermer').focus();
    }
    window.ouvrirAideMbot1 = (titre, html) => ouvrirAide(titre, html);   // aide de la fenetre IA (ia_mbot1.js)
    const fermerAide = () => $('aide-bloc').classList.remove('ouvert');
    $('aide-fermer').addEventListener('click', fermerAide);
    $('aide-bloc').addEventListener('keydown', e => { if (e.key === 'Escape') fermerAide(); });
    $('aide-bloc').addEventListener('mousedown', e => { if (e.target === $('aide-bloc')) fermerAide(); });
    $('aide-inserer').addEventListener('click', () => { if (exempleAffiche) { insererExemple(exempleAffiche); fermerAide(); } });
    $('aide-remplacer').addEventListener('click', () => {
        if (!exempleAffiche) return;
        if (!confirm("Effacer votre programme et le remplacer par l'exemple ?\n(« Défaire » ou Ctrl+Z le rétablit.)")) return;
        insererExemple(exempleAffiche, true);
        fermerAide();
    });

    // Exemple d'un bloc (exemples_aide.js), repris de l'editeur mBot2 : petit espace Blockly en lecture seule,
    // cree une fois puis reutilise, au theme de l'editeur.
    const piles = ex => JSON.parse(JSON.stringify(ex.blocs)).map((b, i) => Object.assign(b, { x: 0, y: i * 1000 }));
    let espaceExemple = null;
    function afficherExempleEnBlocs(ex) {
        const conteneur = $('aide-exemple-blocs');
        try {
            if (!espaceExemple) {
                espaceExemple = Blockly.inject(conteneur, {
                    media: 'lib/blockly/media/', renderer: 'geras', theme: themeCourant(),
                    readOnly: true, sounds: false, trashcan: false,
                    zoom: { controls: false, wheel: false, pinch: false, startScale: 1 },
                    move: { scrollbars: true, drag: true, wheel: false },
                });
                // inject() fait de ce petit espace l'espace « principal » de Blockly (copier-coller, annulation) :
                // ce role revient au vrai programme.
                Blockly.common.setMainWorkspace(ws);
                new MutationObserver(() => espaceExemple.setTheme(themeCourant()))
                    .observe(racine, { attributes: true, attributeFilter: ['data-theme', 'data-contrast', 'data-saison'] });
            }
            espaceExemple.clear();
            espaceExemple.setScale(1);
            Blockly.svgResize(espaceExemple);
            Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: piles(ex) } }, espaceExemple);
            let y = 0;   // piles rangees les unes sous les autres
            for (const b of espaceExemple.getTopBlocks(true)) {
                const pos = b.getRelativeToSurfaceXY();
                b.moveBy(-pos.x, y - pos.y);
                y += b.getHeightWidth().height + 24;
            }
            // Echelle reduite si le programme depasse la zone, pour le voir en entier.
            const zone = espaceExemple.getBlocksBoundingBox();
            const echelle = Math.max(0.4, Math.min(1, (conteneur.clientWidth - 24) / (zone.right - zone.left),
                                                      (conteneur.clientHeight - 24) / (zone.bottom - zone.top)));
            espaceExemple.setScale(echelle);
            espaceExemple.scroll(12 - zone.left * echelle, 12 - zone.top * echelle);
        } catch (e) {
            console.error('Exemple en blocs :', e);
        }
    }
    /** Code C++ de l'exemple, calcule dans un espace temporaire (le programme en cours n'est pas touche). */
    function codeExemple(ex) {
        const espace = new Blockly.Workspace();
        try {
            Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: piles(ex) } }, espace);
            return genererArduino(espace).trim();
        } catch (e) {
            console.error('Code de l\'exemple :', e);
            return '';
        } finally {
            espace.dispose();
            majCode();   // le generateur C++ est partage : on le remet sur le vrai programme
        }
    }
    /**
     * Ajoute l'exemple sous les blocs existants, en un seul pas d'annulation (Ctrl+Z). « quand le programme démarre »
     * est unique : si le programme en a deja un, les blocs de l'exemple s'ajoutent a la fin du sien.
     */
    function insererExemple(ex, remplacer) {
        // Un seul groupe d'evenements pour l'effacement (remplacement) et l'ajout : un seul Ctrl+Z annule le tout.
        Blockly.Events.setGroup(true);
        if (remplacer) ws.clear();
        let x = 40, y = 40;
        const existants = ws.getTopBlocks(false);
        if (existants.length) {
            const zones = existants.map(b => b.getBoundingRectangle());
            x = Math.min(...zones.map(r => r.left));
            y = Math.max(...zones.map(r => r.bottom)) + 60;
        }
        let premier = null, nonAccroche = false;
        try {
            for (const def of piles(ex)) {
                const demarrage = def.type === 'mb_demarrage' && ws.getBlocksByType('mb_demarrage', false)[0];
                if (demarrage) {
                    if (!def.next) continue;
                    let dernier = demarrage;
                    while (dernier.getNextBlock()) dernier = dernier.getNextBlock();
                    const b = Blockly.serialization.blocks.append(def.next.block, ws, { recordUndo: true });
                    if (dernier.nextConnection && b.previousConnection) dernier.nextConnection.connect(b.previousConnection);
                    else {   // « répéter indéfiniment » termine deja la pile : rien ne peut s'accrocher dessous
                        const pos = b.getRelativeToSurfaceXY();
                        b.moveBy(x - pos.x, y - pos.y); y = b.getBoundingRectangle().bottom + 40;
                        nonAccroche = true;
                    }
                    premier = premier || b;
                    continue;
                }
                const b = Blockly.serialization.blocks.append(def, ws, { recordUndo: true });
                const pos = b.getRelativeToSurfaceXY();
                b.moveBy(x - pos.x, y - pos.y);
                y = b.getBoundingRectangle().bottom + 40;
                premier = premier || b;
            }
            // Grisage des blocs ajoutes a part, dans le meme groupe : sinon il forme un pas d'annulation a lui seul.
            griserOrphelins();
        } finally {
            Blockly.Events.setGroup(false);
        }
        if (nonAccroche) window.consoleAjouterLigne('Exemple ajouté à part (grisé) : votre « quand le programme démarre » se termine par « répéter indéfiniment ». ' +
            'Déplacez les blocs de l\'exemple là où vous les voulez.', 'info');
        if (premier) {
            try { ws.centerOnBlock(premier.id); } catch (e) { /* le centrage n'est qu'un confort */ }
            premier.select();
        }
    }
    const echapper = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    Blockly.ContextMenuRegistry.registry.register({
        id: 'aide_bloc_mbot1', scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK, weight: -100,   // en tête, comme la R4
        displayText: 'Expliquer ce bloc',
        preconditionFn: () => 'enabled',
        callback: (scope) => {
            const b = scope.block;
            const aide = typeof b.tooltip === 'function' ? b.tooltip() : b.tooltip;
            let cpp = '';
            try {
                // Un bloc grise (hors du programme) ne produit aucun code : il est reactive le temps de la
                // generation, sans evenement (ni annulation, ni sauvegarde, ni regrisage pendant ce temps).
                const raisons = Array.from(b.getDisabledReasons ? b.getDisabledReasons() : []);
                const grise = raisons.length > 0;
                Blockly.Events.disable();
                try {
                    if (grise) raisons.forEach(r => b.setDisabledReason(false, r));
                    Arduino.init(ws);
                    const r = Arduino.blockToCode(b, true);
                    cpp = (Array.isArray(r) ? r[0] : r) || '';
                } finally {
                    if (grise) raisons.forEach(r => b.setDisabledReason(true, r));
                    Blockly.Events.enable();
                }
                if (b.type.startsWith('procedures_def')) cpp = Object.entries(Arduino.definitions_).filter(([k]) => k.startsWith('f_')).map(([, d]) => d)[0] || '';
            } catch (e) { cpp = ''; }
            if (b.type === 'mb_demarrage') cpp = 'void setup() {\n  // les blocs placés dessous\n}';
            else if (b.type.startsWith('scene_')) cpp = '';   // simulation seulement : rien sur le robot
            else if (b.type === 'ia_lorsque_reconnu' || b.type === 'ia_qr_lorsque_lu') {
                cpp = Object.entries(Arduino.definitions_).filter(([k]) => k.startsWith('f__ia_')).map(([, d]) => d)[0] || '';
            }
            majCode();   // le generateur C++ est partage : on le remet sur le vrai programme
            ouvrirAide('Aide : ' + b.toString(Infinity, '…'),
                '<p>' + echapper(aide || 'Pas d\'aide pour ce bloc.') + '</p>' +
                (cpp.trim() ? '<p>En C++ (Arduino, bibliothèque MeMCore) :</p><pre><code>' + echapper(cpp.trim()) + '</code></pre>' : ''),
                (window.EXEMPLES_AIDE_MBOT1 || {})[b.type]);
        },
    });
    $('aide-envoi').addEventListener('click', () => ouvrirAide('Brancher et programmer le mBot1',
        '<p><b>Navigateur :</b> Chrome ou Edge sur ordinateur (le robot est relié par Web Serial).</p>' +
        '<p><b>Pilote :</b> sous Windows, la carte mCore apparaît comme « USB-SERIAL CH340 » dans le Gestionnaire de périphériques. ' +
        'Si elle n\'apparaît pas, installez le pilote CH340 (fourni avec mBlock).</p>' +
        '<p><b>Envoyer au robot :</b> un clic suffit. La première fois sur un ordinateur, le navigateur demande le port (choisir « USB-SERIAL CH340 ») ; ' +
        'ensuite il s\'en souvient. Le bouton se remplit pendant l\'envoi, puis affiche « Envoyé ! ». La flèche ▾ voisine donne les options ' +
        '(changer de port, microprogramme du mode direct, fenêtre de dépannage). Le programme est compilé sur cet ordinateur (serveur local lancé par <code>lancer_projet.bat</code>), ' +
        'puis enregistré dans la carte. Le robot fonctionne ensuite seul, même débranché, et garde le programme après l\'extinction.</p>' +
        '<p><b>Mode direct :</b> le programme s\'exécute dans l\'ordinateur et pilote le robot par le câble, sans compiler : pratique pour ' +
        'essayer vite. Il faut le microprogramme du mode direct (installé d\'usine ; sinon : « Envoyer au robot » puis « Installer le microprogramme du mode direct »). ' +
        'Envoyer un programme remplace ce microprogramme.</p>' +
        '<p><b>Mesures :</b> le bloc « écrire … dans la console de l\'ordinateur » envoie un texte par le câble ; ' +
        'cliquez sur « Écouter le robot » dans la console pour le lire.</p>' +
        '<p><b>Programme bloqué :</b> éteignez puis rallumez le robot, ou renvoyez un programme.</p>'));
    $('aide-simulateur').addEventListener('click', () => ouvrirAide('Utiliser le simulateur',
        '<p>Le robot est vu de dessus, sur une piste de 200 × 150 cm. Choisissez la piste dans la liste, puis « Lancer la simulation ».</p>' +
        '<p>Glissez le robot ou un obstacle avec la souris ; la molette au-dessus du robot le fait pivoter ; un double-clic retire un obstacle.</p>' +
        '<p>Le bouton de la carte et les touches de la télécommande se maintiennent appuyés avec la souris. Le curseur règle la lumière ambiante.</p>' +
        '<p>Les deux points sous l\'avant du robot sont les capteurs du suiveur de ligne (verts quand ils voient la ligne) ; le trait bleu pointillé est le faisceau des ultrasons.</p>' +
        '<p class="remarque">Le simulateur est une approximation : roues de 6,6 cm et entraxe de 10,9 cm mesurés sur la photo, vitesse de 150 tr/min à 100 % estimée. ' +
        'Sur le vrai robot, la vitesse dépend aussi des piles : réglez les durées des virages en essayant.</p>'));

    // ==========================================
    // 10. DEMARRAGE
    // ==========================================
    ws.addChangeListener(e => {
        if (e.isUiEvent) return;
        if (e.type === Blockly.Events.BLOCK_MOVE || e.type === Blockly.Events.BLOCK_CREATE) griserOrphelins();
        // Premier bloc « Scène » pose : l'onglet « Scène » s'affiche pour qu'on voie ce qu'il fait.
        if (e.type === Blockly.Events.BLOCK_CREATE && sceneActive) {
            const ids = new Set(e.ids || []);
            const scene = ws.getAllBlocks(false).filter(b => b.type.startsWith('scene_'));
            if (scene.length && scene.every(b => ids.has(b.id))) choisirVue('scene');
        }
        if (e.type === Blockly.Events.BLOCK_CREATE || e.type === Blockly.Events.BLOCK_DELETE || e.type === Blockly.Events.BLOCK_CHANGE) majScene();
        majCode();
        sauverAuto();
    });
    let etatInitial = null;
    try { etatInitial = JSON.parse(localStorage.getItem(CLE_AUTO)); } catch (e) { etatInitial = null; }
    if (etatInitial && etatInitial.blocs) {
        try { chargerEtat(etatInitial); } catch (e) { chargerExemple('vide'); }
    } else chargerExemple('vide');
    majLancer();
    window.consoleAjouterLigne('Éditeur mBot1 prêt. Assemblez vos blocs sous « quand le programme démarre », puis lancez la simulation, essayez en mode direct ou envoyez le programme au robot.', 'info');
    window.mbot1Test = { ws, genererArduino: () => genererArduino(ws), genererSimu: () => genererSimu(ws), chargerExemple, EXEMPLES, activerScene, choisirVue };
})();
