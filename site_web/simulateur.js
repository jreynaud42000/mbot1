// simulateur.js — mBot1 simule en 2D, vue de dessus, sur une piste a l'echelle (unites : cm, s, degres).
//
// Le programme des blocs est traduit en JavaScript asynchrone par blocs.js (generateur « SIMU ») ; il appelle
// l'objet R cree ici a chaque lancement (direct.js fournit le meme objet R pour le vrai robot). Le robot avance
// selon la vitesse de ses deux roues (entrainement differentiel) ; les capteurs lisent la piste : ultrasons par
// lancer de rayons sur les obstacles et les murs, suiveur de ligne par lecture du sol sous ses 2 capteurs.
//
// Pistes en dalles de 25 cm (« Puzzle concours » et « Ma piste », editeur de dalles), avec leur relief (rampes, etages,
// bascule, pont), et vue 3D (vue3d.js) : repris de l'editeur mBot2 (dec. 2026). Le mBot1 n'a pas de gyroscope : le relief
// agit sur la vitesse et les chutes, aucun bloc ne lit la pente.
//
// Dimensions : mBot ≈ 17 × 13 cm (Makeblock), ultrasons 3 a 400 cm (MeUltrasonicSensor). Le robot est dessine avec
// la photo vue de dessus mbot1.png ; diametre des roues, entraxe et contour sont mesures sur cette photo (13 cm de
// large = 352 pixels, perspective comprise : a confirmer a la regle). Vitesse des moteurs NON documentee : estimee (RPM_100).

(function () {
    'use strict';
    const $ = id => document.getElementById(id);

    // ---------- Geometrie du robot (cm ; f = vers l'avant depuis l'axe des roues, l = vers la droite) ----------
    const ROUE_D = 6.6;             // diametre des roues (mesure sur la photo)
    const ENTRAXE = 10.9;           // distance entre les milieux des deux roues (mesuree sur la photo)
    const RPM_100 = 150;            // vitesse des roues a 100 % (moteurs 6 V, estimee)
    const CORPS = { arriere: -6, avant: 10.2, demiLargeur: 6.5 };
    const ULTRASONS_F = 9.4;
    // Photo vue de dessus (avant en haut) : echelle et position de l'axe des roues, en pixels de mbot1.png.
    const PHOTO = { pxParCm: 27.1, centreX: 175, axeY: 284 };
    // LED de la carte sur la photo (positions approximatives : les LED sont sous le capot).
    const LEDS_PHOTO = [[200, 74], [150, 74]];   // LED 1 a droite, LED 2 a gauche
    const photo = new Image();
    photo.src = 'mbot1.png';
    const LIGNE_F = 7;
    const LIGNE_L = { gauche: -0.8, droit: 0.8 };   // les 2 capteurs du suiveur de ligne (ecart estime 1,6 cm)
    const TAU_MOTEUR = 0.1;         // temps de reponse des moteurs (s)

    // ---------- Pistes (200 × 150 cm, dessinees a 4 px/cm) ----------
    const LARGEUR = 200, HAUTEUR = 150, ECH = 4;
    // Reglages du panneau (memes curseurs que les simulateurs micro:bit et mBot2, memorises pour ce navigateur) :
    //  - largeur de la ligne noire des pistes, en cm : plus etroite, plus facile de la perdre ;
    //  - echelle du robot : purement visuelle (dessin agrandi), sans effet sur sa position, ses capteurs ni les collisions.
    function lireReglage(cle, defaut, min, max) {
        let v = NaN;
        try { v = parseFloat(localStorage.getItem(cle)); } catch (e) { /* navigation privee */ }
        return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : defaut;
    }
    let LARGEUR_LIGNE = lireReglage('mbot1_largeur_ligne', 2.5, 1, 5);
    let ECHELLE_ROBOT = lireReglage('mbot1_echelle_robot', 1, 1, 4);
    function courbeFermee(ctx, pts) {   // Catmull-Rom fermee passant par tous les points
        const n = pts.length;
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < n; i++) {
            const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
            ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                              p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
        }
    }
    // Fond creme papier, comme le vrai pack de dalles (maquette C, dec. 2026, reprise de l'editeur Maqueen). Les capteurs
    // le lisent comme du blanc (luminance ≈ 0,93 ; seuil de la ligne : 0,5).
    const FOND_PISTE = '#f2eee5';
    function quadrillage(ctx) {
        ctx.strokeStyle = '#e6e1d6'; ctx.lineWidth = 0.15;
        for (let x = 10; x < LARGEUR; x += 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HAUTEUR); ctx.stroke(); }
        for (let y = 10; y < HAUTEUR; y += 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LARGEUR, y); ctx.stroke(); }
    }
    const SINUEUX = [[40, 28], [100, 48], [160, 28], [180, 75], [160, 122], [120, 100], [80, 126], [28, 112], [22, 70]];
    const PISTES = {
        libre: { nom: 'Sol libre', depart: [40, 75, 0], obstacles: [], dessin: quadrillage },
        ovale: {
            nom: 'Ovale (suivi de ligne)', depart: [92, 120, 0], obstacles: [],
            dessin(ctx) {
                quadrillage(ctx);
                ctx.strokeStyle = '#111'; ctx.lineWidth = LARGEUR_LIGNE;
                ctx.beginPath(); ctx.arc(55, 75, 45, Math.PI / 2, 3 * Math.PI / 2); ctx.lineTo(145, 30);
                ctx.arc(145, 75, 45, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.stroke();
            },
        },
        sinueux: {
            nom: 'Circuit sinueux (suivi de ligne)', obstacles: [],
            depart: (() => {   // sur la ligne, capteurs au-dessus du trait, dans le sens du parcours
                const [p0, p1, pn] = [SINUEUX[0], SINUEUX[1], SINUEUX[SINUEUX.length - 1]];
                const a = Math.atan2(p1[1] - pn[1], p1[0] - pn[0]);
                return [p0[0] - Math.cos(a) * LIGNE_F, p0[1] - Math.sin(a) * LIGNE_F, a * 180 / Math.PI];
            })(),
            dessin(ctx) {
                quadrillage(ctx);
                ctx.strokeStyle = '#111'; ctx.lineWidth = LARGEUR_LIGNE; ctx.lineJoin = 'round';
                ctx.beginPath(); courbeFermee(ctx, SINUEUX); ctx.closePath(); ctx.stroke();
            },
        },
        obstacles: {
            nom: 'Arène à obstacles', depart: [22, 75, 0],
            obstacles: [{ x: 70, y: 62, w: 20, h: 26 }, { x: 120, y: 18, w: 18, h: 30 }, { x: 125, y: 100, w: 30, h: 18 }, { x: 165, y: 60, w: 16, h: 16 }],
            dessin: quadrillage,
        },
        // Pistes en dalles de 25 cm (DALLES plus bas) : la piste du concours, et « Ma piste », modifiable avec l'editeur.
        puzzle: { nom: 'Puzzle concours (dalles 25 cm)', depart: [55, 112.5, 0], obstacles: [], grille: () => GRILLE_CONCOURS,
                  dessin: c => dessinerGrille(c, GRILLE_CONCOURS) },
        perso: { nom: 'Ma piste (dalles)', get depart() { return perso.depart; }, obstacles: [], grille: () => perso.grille,
                 dessin: c => dessinerGrille(c, perso.grille) },
        zone: {
            nom: 'Zone à ne pas quitter', depart: [100, 75, 0], obstacles: [],
            dessin(ctx) {
                quadrillage(ctx);
                ctx.strokeStyle = '#111'; ctx.lineWidth = LARGEUR_LIGNE;
                ctx.beginPath(); ctx.roundRect(20, 15, 160, 120, 10); ctx.stroke();
            },
        },
    };

    // ---------- Etat ----------
    const horloge = { t: 0, attentes: [] };   // temps de simulation (s) et attentes du programme
    const robot = { x: 40, y: 75, a: 0, cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0 };
    let piste = 'ovale', obstacles = [], sol = null, solDessous = null;   // pixels lus par les capteurs (sur le tablier / dessous)
    // Trois dessins du sol : « fond » pour l'affichage (tablier des ponts en transparence), « fondDessus » tel que le voit un
    // robot sur le tablier, « fondDessous » tel que le voit un robot qui passe sous un pont (sans tablier). Sans pont,
    // les trois sont identiques et seul « fond » est dessine.
    const nouveauFond = () => {
        const cv = document.createElement('canvas');
        cv.width = LARGEUR * ECH; cv.height = HAUTEUR * ECH;
        cv.getContext('2d', { willReadFrequently: true });   // la piste est relue (getImageData) a chaque changement
        return cv;
    };
    const fond = nouveauFond(), fondDessus = nouveauFond(), fondDessous = nouveauFond();
    let modeSol = 'affichage', avecPont = false;
    const canevas = $('piste'), ctx = canevas.getContext('2d');

    /** Dessine le sol de la piste et le relit pour les capteurs (sans toucher au robot ni aux obstacles). */
    let versionSol = 0;   // change a chaque redessin du sol : la vue 3D recopie alors la texture
    function rendreSol(cv, mode) {
        const c = cv.getContext('2d');
        modeSol = mode;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = FOND_PISTE; c.fillRect(0, 0, cv.width, cv.height);
        c.setTransform(ECH, 0, 0, ECH, 0, 0);
        PISTES[piste].dessin(c);
        modeSol = 'affichage';
        return c.getImageData(0, 0, cv.width, cv.height).data;
    }
    function dessinerSol() {
        const p = PISTES[piste];
        avecPont = !!(p.grille && p.grille().some(rangee => rangee.some(cell => cell && DALLES[cell.type] && DALLES[cell.type].pont)));
        const affichage = rendreSol(fond, 'affichage');
        if (avecPont) { sol = rendreSol(fondDessus, 'dessus'); solDessous = rendreSol(fondDessous, 'dessous'); }
        else { sol = affichage; solDessous = affichage; }
        versionSol++;
    }
    function chargerPiste(cle) {
        piste = PISTES[cle] ? cle : 'ovale';
        const p = PISTES[piste];
        dessinerSol();
        obstacles = p.obstacles.map(o => Object.assign({}, o));
        replacer();
        try { localStorage.setItem('mbot1_piste', piste); } catch (e) { /* navigation privee */ }
    }
    function replacer() {
        Object.assign(relief, { tombe: false, z: 0, tangage: 0 });
        basculesEtat = {};
        const [x, y, a] = PISTES[piste].depart;
        Object.assign(robot, { x, y, a: a * Math.PI / 180, cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0 });
        relief.z = hauteur(x, y);
    }

    // ---------- Capteurs ----------
    const avant = (f, l) => [robot.x + Math.cos(robot.a) * f - Math.sin(robot.a) * l, robot.y + Math.sin(robot.a) * f + Math.cos(robot.a) * l];
    function couleurSolEn(x, y) {   // moyenne 3 × 3 pixels (0 a 255)
        let r = 0, g = 0, b = 0, n = 0;
        // Robot au sol sous un pont : ses capteurs voient le sol, pas le tablier.
        const pixels = avecPont && relief.z < 6 && (() => { const l = lieu(x, y); return l && l.d && l.d.pont; })() ? solDessous : sol;
        const cx = Math.round(x * ECH), cy = Math.round(y * ECH);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const px = cx + dx, py = cy + dy;
            if (px < 0 || py < 0 || px >= fond.width || py >= fond.height) { n++; continue; }   // hors piste : noir
            const i = (py * fond.width + px) * 4;
            r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; n++;
        }
        return [r / n, g / n, b / n];
    }
    const luminance = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const surLigne = cote => { const [x, y] = avant(LIGNE_F, LIGNE_L[cote]); return luminance(couleurSolEn(x, y)) < 0.5; };
    /** Valeur de MeLineFollower.readSensors() : bit 1 = gauche, bit 0 = droit, bit a 0 = capteur sur la ligne noire. */
    const valeurLigne = () => (surLigne('gauche') ? 0 : 2) + (surLigne('droit') ? 0 : 1);
    function rayon(x, y, dx, dy) {   // distance jusqu'au premier obstacle ou mur
        let t = Infinity;
        const tranche = (o) => {
            let tmin = -Infinity, tmax = Infinity;
            for (const [p, d, a, b] of [[x, dx, o.x, o.x + o.w], [y, dy, o.y, o.y + o.h]]) {
                if (Math.abs(d) < 1e-9) { if (p < a || p > b) return; continue; }
                let t1 = (a - p) / d, t2 = (b - p) / d;
                if (t1 > t2) [t1, t2] = [t2, t1];
                tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
            }
            if (tmax >= tmin && tmin > 0) t = Math.min(t, tmin);
        };
        obstacles.forEach(tranche);
        if (dx > 0) t = Math.min(t, (LARGEUR - x) / dx); else if (dx < 0) t = Math.min(t, -x / dx);
        if (dy > 0) t = Math.min(t, (HAUTEUR - y) / dy); else if (dy < 0) t = Math.min(t, -y / dy);
        return t;
    }
    function mesureUltrasons() {
        const [x, y] = avant(ULTRASONS_F, 0);
        let d = Infinity;
        for (const ecart of [-0.12, 0, 0.12]) d = Math.min(d, rayon(x, y, Math.cos(robot.a + ecart), Math.sin(robot.a + ecart)));
        return d > 400 ? 400 : Math.max(3, Math.round(d * 10) / 10);
    }

    // ---------- Mouvement ----------
    function collision() {
        const pts = [];
        for (const f of [CORPS.arriere, 2, CORPS.avant]) for (const l of [-CORPS.demiLargeur, 0, CORPS.demiLargeur]) if (f !== 2 || l !== 0) pts.push(avant(f, l));
        return pts.some(([x, y]) => x < 0 || y < 0 || x > LARGEUR || y > HAUTEUR ||
            obstacles.some(o => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h));
    }
    // ---------- Dalles de 25 cm (pistes « Puzzle concours » et « Ma piste ») ----------
    // Comme le « Pack puzzle concours robotique » (Technologie Services, ref. 277697). Chaque dalle est dessinee dans son
    // repere (u vers la droite, v vers le bas, de 0 a 25 cm), la ligne entrant au milieu du bord gauche, puis tournee de
    // rot quarts de tour dans le sens des aiguilles d'une montre. Les pentes montent vers u = 25 (fleche de la legende).
    // Hauteurs ESTIMEES (la fiche du pack ne les donne pas) : etage 1 a 6 cm, etage 2 a 12 cm, pentes d'une dalle
    // (6 cm de denivele, environ 13°), bascule pivotant a 3 cm du sol. A corriger ici apres mesure du vrai pack.
    const DALLE = 25, COLONNES = LARGEUR / DALLE, RANGEES = HAUTEUR / DALLE, PIVOT_BASCULE = 3;
    // Relief en gris bien distincts du fond (visible en 3D) mais tres loin du noir : les capteurs ne le prennent jamais
    // pour la ligne (luminance de l'etage 2 ≈ 0,70 ; seuil 0,5). Memes teintes que l'editeur Maqueen (dec. 2026).
    const GRIS = { pente: '#d5dae0', etage1: '#c3c9d1', etage2: '#adb4be', bascule: '#cfd5dc' };
    const JOINT = '#d6cfc0', SOCLE = '#ddd6c8';
    const trait = (c, ...pts) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) c.lineTo(x, y); c.stroke(); };
    const droite = c => trait(c, [0, 12.5], [25, 12.5]);
    const virage = c => { c.beginPath(); c.arc(0, 25, 12.5, -Math.PI / 2, 0); c.stroke(); };
    const brancheT = c => { droite(c); trait(c, [12.5, 12.5], [12.5, 25]); };
    const brancheX = c => { droite(c); trait(c, [12.5, 0], [12.5, 25]); };
    const vert = (c, x, y) => { c.fillStyle = '#2f9e44'; c.fillRect(x, y, 3, 3); };
    const legende = (c, t) => { c.fillStyle = '#7c848e'; c.font = '3px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.fillText(t, 12.5, 5); };
    const DALLES = {
        droite: { nom: 'Ligne droite', dessin: droite },
        virage: { nom: 'Virage courbe', dessin: virage },
        virage_angle: { nom: 'Virage en angle', dessin: c => trait(c, [0, 12.5], [12.5, 12.5], [12.5, 25]) },
        double_virage: { nom: 'Double virage court', dessin: c => { c.beginPath(); c.moveTo(0, 12.5); c.bezierCurveTo(8, 12.5, 6, 20, 12.5, 20); c.bezierCurveTo(19, 20, 17, 12.5, 25, 12.5); c.stroke(); } },
        zigzag: { nom: 'Zigzag en angle', dessin: c => trait(c, [0, 12.5], [5, 6], [10, 19], [15, 6], [20, 19], [25, 12.5]) },
        zigzag_courbe: { nom: 'Zigzag courbe', dessin: c => { c.beginPath(); c.moveTo(0, 12.5); c.bezierCurveTo(4, 4, 8, 4, 12.5, 12.5); c.bezierCurveTo(17, 21, 21, 21, 25, 12.5); c.stroke(); } },
        discontinue: { nom: 'Ligne discontinue', dessin: c => { trait(c, [0, 12.5], [6, 12.5]); trait(c, [10, 12.5], [15, 12.5]); trait(c, [19, 12.5], [25, 12.5]); } },
        t: { nom: 'Croisement en T', dessin: brancheT },
        t_vert: { nom: 'Croisement en T, tourner (marque verte)', dessin: c => { brancheT(c); vert(c, 5, 15); } },
        t_demitour: { nom: 'Croisement en T, demi-tour (deux marques)', dessin: c => { brancheT(c); vert(c, 5, 15); vert(c, 5, 7); } },
        x: { nom: 'Croisement en X', dessin: brancheX },
        x_vert: { nom: 'Croisement en X, tourner (marque verte)', dessin: c => { brancheX(c); vert(c, 5, 15); } },
        arrivee: { nom: 'Arrivée (ligne rouge)', dessin: c => { droite(c); c.save(); c.strokeStyle = '#e03131'; c.lineWidth = 2; trait(c, [12.5, 3.5], [12.5, 21.5]); c.restore(); } },
        pente1: { nom: 'Pente étage 1 (monte vers la flèche)', fond: GRIS.pente, h: u => 6 * u / 25, dessin: c => { legende(c, 'pente 1 ▸'); droite(c); } },
        pente2: { nom: 'Pente étage 2 (monte vers la flèche)', fond: GRIS.pente, h: u => 6 + 6 * u / 25, dessin: c => { legende(c, 'pente 2 ▸'); droite(c); } },
        etage1: { nom: 'Étage 1, ligne droite', fond: GRIS.etage1, h: () => 6, dessin: c => { legende(c, 'étage 1'); droite(c); } },
        etage1_virage: { nom: 'Étage 1, virage', fond: GRIS.etage1, h: () => 6, dessin: c => { legende(c, 'étage 1'); virage(c); } },
        // Pont : tablier a 12 cm, evide dessous ; au sol, une ligne le croise a angle droit (passage inferieur).
        etage2: { nom: 'Étage 2, ligne droite (pont, passage dessous)', fond: GRIS.etage2, pont: true, h: () => 12,
                  sol: c => trait(c, [12.5, 0], [12.5, 25]), dessin: c => { legende(c, 'étage 2 · pont'); droite(c); } },
        etage2_virage: { nom: 'Étage 2, virage', fond: GRIS.etage2, h: () => 12, dessin: c => { legende(c, 'étage 2'); virage(c); } },
        bascule: { nom: 'Bascule', fond: GRIS.bascule, bascule: true, dessin: c => {
            legende(c, 'bascule'); droite(c);
            c.save(); c.strokeStyle = '#8a929c'; c.lineWidth = 0.4; c.setLineDash([1.5, 1.5]); trait(c, [12.5, 0], [12.5, 25]); c.restore();
        } },
    };
    /** Une dalle dans son repere de 25 x 25 cm, tournee de cell.rot quarts de tour. */
    // Pont (d.pont) selon modeSol : « dessous » = seulement la ligne au sol ; « dessus » = tablier opaque ;
    // « affichage » = ligne au sol, puis tablier en transparence avec sa ligne.
    function dessinerDalle(c, cell) {
        const d = DALLES[cell.type];
        if (!d) return;
        c.save();
        c.translate(12.5, 12.5); c.rotate((cell.rot || 0) * Math.PI / 2); c.translate(-12.5, -12.5);
        c.strokeStyle = '#111'; c.lineWidth = LARGEUR_LIGNE; c.lineJoin = 'round'; c.lineCap = 'butt';
        if (d.pont && modeSol !== 'dessus') d.sol(c);
        if (d.pont && modeSol === 'dessous') { c.restore(); return; }
        if (d.fond) {
            c.globalAlpha = d.pont && modeSol === 'affichage' ? 0.6 : 1;
            c.fillStyle = d.fond; c.fillRect(0, 0, DALLE, DALLE);
            c.globalAlpha = 1;
        }
        c.strokeStyle = '#111'; c.lineWidth = LARGEUR_LIGNE;
        d.dessin(c);
        c.restore();
    }
    // ---------- Joints en puzzle (maquette C, dec. 2026, repris de l'editeur Maqueen) ----------
    // Comme le vrai pack : deux tenons par bord de dalle, a 5,5 cm et 19,5 cm du coin, donc toujours a cote de la ligne
    // (qui entre au milieu du bord, 12,5 cm). Sens alterne d'un tenon a l'autre. Sur le pourtour, les tenons sont des
    // encoches remplies de la couleur de la table (SOCLE).
    const TENONS = [5.5, 19.5], R_TENON = 1.6;
    /** Ajoute au chemin courant un tenon centre en (x, y) sur un bord dirige selon (ux, uy), saillant du cote s (+1/-1). */
    function tenon(c, x, y, ux, uy, s) {
        const nx = -uy * s, ny = ux * s, r = R_TENON;
        const P = (a, b) => [x + ux * a + nx * b, y + uy * a + ny * b];
        c.lineTo(...P(-r, 0));
        c.bezierCurveTo(...P(-r * 0.3, r * 0.3), ...P(-r * 1.5, r * 1.9), ...P(0, r * 1.9));
        c.bezierCurveTo(...P(r * 1.5, r * 1.9), ...P(r * 0.3, r * 0.3), ...P(r, 0));
    }
    /** Bord droit de (x0, y0) sur une longueur L, avec ses tenons ; sens(i) donne le cote de chaque tenon. */
    function bordPuzzle(c, x0, y0, ux, uy, L, sens) {
        c.moveTo(x0, y0);
        let i = 0;
        for (let a = 0; a < L; a += DALLE) for (const f of TENONS) { tenon(c, x0 + ux * (a + f), y0 + uy * (a + f), ux, uy, sens(i)); i++; }
        c.lineTo(x0 + ux * L, y0 + uy * L);
    }
    function jointsPuzzle(c) {
        c.save();
        // « darken » : le joint fonce le fond et les rampes mais laisse la ligne noire intacte (lecture des capteurs).
        c.globalCompositeOperation = 'darken';
        c.strokeStyle = JOINT; c.lineWidth = 0.35; c.lineJoin = 'round'; c.setLineDash([]);
        let k = 0;
        for (let x = DALLE; x < LARGEUR; x += DALLE, k++) { c.beginPath(); bordPuzzle(c, x, 0, 0, 1, HAUTEUR, i => ((i + k) % 2 ? 1 : -1)); c.stroke(); }
        for (let y = DALLE; y < HAUTEUR; y += DALLE, k++) { c.beginPath(); bordPuzzle(c, 0, y, 1, 0, LARGEUR, i => ((i + k) % 2 ? 1 : -1)); c.stroke(); }
        // Pourtour : encoches tournees vers l'interieur, remplies de la couleur de la table.
        c.fillStyle = SOCLE;
        const pourtour = [[0, 0, 1, 0, LARGEUR], [LARGEUR, 0, 0, 1, HAUTEUR], [LARGEUR, HAUTEUR, -1, 0, LARGEUR], [0, HAUTEUR, 0, -1, HAUTEUR]];
        for (const [x0, y0, ux, uy, L] of pourtour) {
            for (let a = 0; a < L; a += DALLE) for (const f of TENONS) {
                const x = x0 + ux * (a + f), y = y0 + uy * (a + f);
                c.beginPath(); c.moveTo(x - ux * R_TENON, y - uy * R_TENON); tenon(c, x, y, ux, uy, 1); c.closePath(); c.fill(); c.stroke();
            }
        }
        c.restore();
    }
    function dessinerGrille(c, grille) {
        grille.forEach((rangee, r) => rangee.forEach((cell, col) => {
            if (!cell) return;
            c.save(); c.translate(col * DALLE, r * DALLE); dessinerDalle(c, cell); c.restore();
        }));
        jointsPuzzle(c);
    }
    const grilleVide = () => Array.from({ length: RANGEES }, () => Array(COLONNES).fill(null));
    const copieGrille = g => g.map(rangee => rangee.map(cell => (cell ? { type: cell.type, rot: cell.rot || 0 } : null)));
    // Piste du concours : boucle avec zigzag, bascule, ligne discontinue, T avec marque verte (branche a droite), montee a
    // l'etage 1 (virage) puis a l'etage 2, descente, croisement en X et arrivee rouge.
    const GRILLE_CONCOURS = (() => {
        const g = grilleVide(), p = (c, r, type, rot = 0) => { g[r][c] = { type, rot }; };
        p(1, 1, 'virage', 3); p(2, 1, 'pente1'); p(3, 1, 'pente2'); p(4, 1, 'etage2'); p(5, 1, 'pente2', 2); p(6, 1, 'etage1_virage');
        p(1, 2, 'x'); p(6, 2, 'pente1', 3);
        p(1, 3, 'arrivee', 1); p(6, 3, 't_vert', 3); p(7, 3, 'droite');
        p(1, 4, 'virage', 2); p(2, 4, 'droite'); p(3, 4, 'zigzag'); p(4, 4, 'bascule'); p(5, 4, 'discontinue'); p(6, 4, 'virage', 1);
        return g;
    })();
    // « Ma piste » : modifiable avec l'editeur, gardee dans ce navigateur et enregistree avec le programme (.ino).
    const CLE_PERSO = 'mbot1_piste_perso';
    const perso = { grille: grilleVide(), depart: [37.5, 112.5, 0] };
    function grilleValide(g) {
        return Array.isArray(g) && g.length === RANGEES && g.every(r => Array.isArray(r) && r.length === COLONNES &&
            r.every(cell => cell === null || (cell && DALLES[cell.type] && [0, 1, 2, 3].includes(cell.rot || 0))));
    }
    try {
        const m = JSON.parse(localStorage.getItem(CLE_PERSO));
        if (m && grilleValide(m.grille)) { perso.grille = copieGrille(m.grille); if (Array.isArray(m.depart) && m.depart.length === 3) perso.depart = m.depart.map(Number); }
    } catch (e) { /* rien de memorise */ }
    function sauverPerso() { try { localStorage.setItem(CLE_PERSO, JSON.stringify(perso)); } catch (e) { /* navigation privee */ } }

    // ---------- Relief des dalles ----------
    const relief = { tombe: false, z: 0, tangage: 0 };
    let basculesEtat = {};   // « colonne,rangee » -> +1 (cote u = 0 en bas) ... -1 (cote u = 25 en bas)
    /** Dalle sous le point (x, y) et coordonnees du point dans le repere de la dalle, ou null. */
    function lieu(x, y) {
        const p = PISTES[piste];
        if (!p || !p.grille) return null;
        const c = Math.floor(x / DALLE), r = Math.floor(y / DALLE);
        if (c < 0 || r < 0 || c >= COLONNES || r >= RANGEES) return null;
        const cell = p.grille()[r][c];
        if (!cell) return null;
        const th = (cell.rot || 0) * Math.PI / 2, dx = x - c * DALLE - 12.5, dy = y - r * DALLE - 12.5;
        return { c, r, cell, d: DALLES[cell.type], u: 12.5 + dx * Math.cos(th) + dy * Math.sin(th), v: 12.5 - dx * Math.sin(th) + dy * Math.cos(th) };
    }
    /** Hauteur du sol fixe, sans les bascules ni le tablier des ponts (sol de la vue 3D), en cm. */
    function hauteurFixe(x, y) {
        const l = lieu(x, y);
        return l && l.d && l.d.h && !l.d.pont ? l.d.h(l.u, l.v) : 0;
    }
    /** Hauteur sous le robot, bascules et ponts compris, en cm. Sur un pont, le robot reste a son niveau :
     *  sur le tablier s'il y arrive d'en haut (zRef au-dessus de 6 cm), au sol dessous sinon. */
    function hauteur(x, y, zRef = relief.z) {
        const l = lieu(x, y);
        if (l && l.d && l.d.pont) return zRef > 6 ? l.d.h(l.u, l.v) : 0;
        if (l && l.d && l.d.bascule) {
            const t = basculesEtat[l.c + ',' + l.r] ?? 1;
            return PIVOT_BASCULE + t * PIVOT_BASCULE * (l.u - 12.5) / 12.5;
        }
        return hauteurFixe(x, y);
    }
    /** Bascule : elle penche du cote ou se trouve le centre du robot (environ 0,4 s pour basculer). */
    // Une fois le robot passe, elle revient a sa position de depart (cote d'entree u = 0 en bas) en environ 1 s.
    function majBascule(dt) {
        const l = lieu(robot.x, robot.y);
        const ici = l && l.d && l.d.bascule ? l.c + ',' + l.r : null;
        for (const cle of Object.keys(basculesEtat)) {
            if (cle === ici) continue;
            const t = basculesEtat[cle] + Math.min(dt * 2, 1 - basculesEtat[cle]);
            if (t >= 1) delete basculesEtat[cle]; else basculesEtat[cle] = t;
        }
        if (!ici) return;
        const t = basculesEtat[ici] ?? 1, cible = l.u > 12.5 ? -1 : 1;
        basculesEtat[ici] = t + Math.max(-dt * 5, Math.min(dt * 5, cible - t));
    }
    /** Bascules de la piste, pour la vue 3D. */
    function listeBascules() {
        const p = PISTES[piste], liste = [];
        if (p && p.grille) p.grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
            if (cell && DALLES[cell.type] && DALLES[cell.type].bascule) liste.push({ c, r, rot: cell.rot || 0, t: basculesEtat[c + ',' + r] ?? 1 });
        }));
        return liste;
    }

    let bloque = false;
    function avancer(dt) {
        const k = 1 - Math.exp(-dt / TAU_MOTEUR);
        robot.rpmG += (robot.cibleG - robot.rpmG) * k;
        robot.rpmD += (robot.cibleD - robot.rpmD) * k;
        const ancien = { x: robot.x, y: robot.y, a: robot.a };
        const vG = robot.rpmG / 60 * Math.PI * ROUE_D, vD = robot.rpmD / 60 * Math.PI * ROUE_D;   // cm/s
        robot.a += (vG - vD) / ENTRAXE * dt;   // repere ecran (y vers le bas) : roue gauche plus rapide = virage a droite
        // En pente, le robot perd un peu de vitesse en montee et en gagne en descente.
        const facteurPente = Math.max(0.5, Math.min(1.5, 1 - 0.3 * Math.sin(relief.tangage)));
        robot.x += Math.cos(robot.a) * (vG + vD) / 2 * dt * facteurPente;
        robot.y += Math.sin(robot.a) * (vG + vD) / 2 * dt * facteurPente;
        bloque = collision();
        const zNouveau = hauteur(robot.x, robot.y);
        if (!bloque && zNouveau - relief.z > 3) bloque = true;   // bord d'un etage pris de cote : infranchissable
        if (bloque) Object.assign(robot, ancien);   // contre un mur : le robot reste en place, ses roues patinent
        else {
            if (relief.z - zNouveau > 3 && !relief.tombe) {   // sortie par le bord d'un etage : chute
                relief.tombe = true;
                relief.tangage = 0;
                Object.assign(robot, { cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0 });
                console_('Le robot est tombé de l\'étage (chute de ' + Math.round(relief.z - zNouveau) + ' cm). « Replacer » le remet au départ.', 'err');
            }
            relief.z = zNouveau;
        }
        majBascule(dt);
        if (!relief.tombe) {   // tangage : difference de hauteur entre l'avant et l'arriere du robot
            const [xa, ya] = avant(6, 0), [xr, yr] = avant(-6, 0);
            relief.tangage = Math.atan2(hauteur(xa, ya) - hauteur(xr, yr), 12);
            relief.z = hauteur(robot.x, robot.y);
        }
    }

    // ---------- Dessin ----------
    let voirCapteurs = true;
    const ledsRobot = [[0, 0, 0], [0, 0, 0]];   // LED 1, LED 2
    function dessiner() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(fond, 0, 0);
        ctx.setTransform(ECH, 0, 0, ECH, 0, 0);
        ctx.strokeStyle = '#495057'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, LARGEUR - 1, HAUTEUR - 1);
        if (edition.actif) dessinerEdition();
        for (const o of obstacles) {
            ctx.fillStyle = '#b07a46'; ctx.fillRect(o.x, o.y, o.w, o.h);
            ctx.strokeStyle = '#7a4f26'; ctx.lineWidth = 0.6; ctx.strokeRect(o.x, o.y, o.w, o.h);
            ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + o.w, o.y + o.h); ctx.moveTo(o.x + o.w, o.y); ctx.lineTo(o.x, o.y + o.h); ctx.stroke();
        }
        if (voirCapteurs) {
            const [x, y] = avant(ULTRASONS_F, 0), d = mesureUltrasons();
            ctx.strokeStyle = 'rgba(28, 126, 214, 0.75)'; ctx.lineWidth = 0.5; ctx.setLineDash([2, 1.5]);
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(robot.a) * d, y + Math.sin(robot.a) * d); ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.save();
        ctx.translate(robot.x, robot.y); ctx.rotate(robot.a);
        ctx.save();
        ctx.scale(ECHELLE_ROBOT, ECHELLE_ROBOT);   // echelle visuelle seulement : les capteurs restent a leur vraie place
        const k = PHOTO.pxParCm;
        if (photo.complete && photo.naturalWidth) {
            // Photo (avant en haut) tournee d'un quart de tour : le haut de l'image pointe vers l'avant du robot.
            ctx.save(); ctx.rotate(Math.PI / 2);
            ctx.drawImage(photo, -PHOTO.centreX / k, -PHOTO.axeY / k, photo.naturalWidth / k, photo.naturalHeight / k);
            ctx.restore();
        } else {   // photo pas encore chargee : silhouette simple
            ctx.fillStyle = '#222';
            ctx.fillRect(-ROUE_D / 2, -CORPS.demiLargeur, ROUE_D, 2);
            ctx.fillRect(-ROUE_D / 2, CORPS.demiLargeur - 2, ROUE_D, 2);
            ctx.fillStyle = '#2f7fd1';
            ctx.beginPath(); ctx.roundRect(CORPS.arriere, -CORPS.demiLargeur + 2, CORPS.avant - CORPS.arriere, 2 * CORPS.demiLargeur - 4, 1.5); ctx.fill();
        }
        if (bloque) {   // contre un mur ou un obstacle : voile rouge
            ctx.fillStyle = 'rgba(201, 42, 42, 0.45)';
            ctx.beginPath(); ctx.roundRect(CORPS.arriere, -CORPS.demiLargeur, CORPS.avant - CORPS.arriere, 2 * CORPS.demiLargeur, 1.5); ctx.fill();
        }
        // LED de la carte, allumees par-dessus la photo
        LEDS_PHOTO.forEach(([px, py], i) => {
            const [r, g, b] = ledsRobot[i];
            if (!(r || g || b)) return;
            const f = (PHOTO.axeY - py) / k, l = (px - PHOTO.centreX) / k;
            const halo = ctx.createRadialGradient(f, l, 0, f, l, 1.6);
            halo.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
            halo.addColorStop(0.4, 'rgba(' + r + ',' + g + ',' + b + ',0.8)');
            halo.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(f, l, 1.6, 0, 2 * Math.PI); ctx.fill();
        });
        ctx.restore();
        // capteurs de ligne
        for (const [cote, l] of Object.entries(LIGNE_L)) {
            ctx.fillStyle = voirCapteurs && surLigne(cote) ? '#40c057' : '#adb5bd';
            ctx.beginPath(); ctx.arc(LIGNE_F, l, 0.55, 0, 2 * Math.PI); ctx.fill();
        }
        ctx.restore();
        // Robot au sol sous un pont : le tablier passe par-dessus lui, redessine en transparence.
        if (avecPont && relief.z < 6) {
            const D = DALLE * ECH;
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = 0.55;
            PISTES[piste].grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
                if (cell && DALLES[cell.type] && DALLES[cell.type].pont) ctx.drawImage(fondDessus, c * D, r * D, D, D, c * D, r * D, D, D);
            }));
            ctx.restore();
        }
    }
    function majMesures() {
        $('m-distance').textContent = mesureUltrasons().toLocaleString('fr-FR') + ' cm';
        $('m-ligne').textContent = (surLigne('gauche') ? '●' : '○') + ' ' + (surLigne('droit') ? '●' : '○') + '  (' + valeurLigne() + ')';
        $('m-gauche').textContent = Math.round(robot.rpmG / RPM_100 * 100) + ' %';
        $('m-droite').textContent = Math.round(robot.rpmD / RPM_100 * 100) + ' %';
    }

    // ---------- LED de la carte ----------
    const ledsDom = [$('mc-led1'), $('mc-led2')];
    function majLeds() {
        ledsDom.forEach((el, i) => {
            const [r, g, b] = ledsRobot[i];
            const allumee = r || g || b;
            el.style.background = allumee ? 'rgb(' + r + ',' + g + ',' + b + ')' : '';
            el.style.boxShadow = allumee ? '0 0 10px 3px rgba(' + r + ',' + g + ',' + b + ',0.8)' : '';
        });
    }
    function poserLed(id, r, g, b) {
        const c = [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(Number(x) || 0))));
        if (Number(id) === 0) ledsRobot.forEach((_, i) => { ledsRobot[i] = c.slice(); });
        else { const i = Number(id) - 1; if (i >= 0 && i < 2) ledsRobot[i] = c; }
        majLeds();
    }

    // ---------- Buzzer (Web Audio) ----------
    let audio = null, oscillateur = null;
    function jouerFrequence(f, duree) {
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            arreterSon();
            const o = audio.createOscillator(), g = audio.createGain();
            o.type = 'square'; o.frequency.value = Math.max(20, Math.min(5000, f));
            g.gain.value = 0.08;
            o.connect(g).connect(audio.destination);
            o.start(); o.stop(audio.currentTime + duree);
            oscillateur = o;
        } catch (e) { /* pas de son disponible : la simulation continue */ }
        $('v-son').textContent = 'Buzzer : ' + Math.round(f) + ' Hz';
    }
    function arreterSon() { if (oscillateur) { try { oscillateur.stop(); } catch (e) { /* deja arrete */ } oscillateur = null; } $('v-son').textContent = 'Buzzer : —'; }

    // ---------- Capteur de lumiere, bouton de la carte, telecommande ----------
    const majLumiere = () => { $('v-lumiere').textContent = $('r-lumiere').value; };
    $('r-lumiere').addEventListener('input', majLumiere); majLumiere();
    let boutonEnfonce = false;
    const btnCarte = $('mc-bouton');
    btnCarte.addEventListener('pointerdown', e => { e.preventDefault(); boutonEnfonce = true; btnCarte.classList.add('appuye'); });
    for (const ev of ['pointerup', 'pointerleave']) btnCarte.addEventListener(ev, () => { boutonEnfonce = false; btnCarte.classList.remove('appuye'); });
    let toucheIR = null;
    document.querySelectorAll('[data-ir]').forEach(el => {
        el.addEventListener('pointerdown', e => { e.preventDefault(); toucheIR = Number(el.dataset.ir); el.classList.add('appuye'); });
        for (const ev of ['pointerup', 'pointerleave']) el.addEventListener(ev, () => { if (toucheIR === Number(el.dataset.ir)) toucheIR = null; el.classList.remove('appuye'); });
    });
    const sortiesPorts = {};   // etats ecrits sur les broches des ports RJ25 (affiches dans les mesures)

    // ---------- Aides communes au simulateur et au mode direct ----------
    function texte(x) {   // conversion en texte proche de l'affichage Arduino (2 decimales au plus)
        if (x === true) return '1';
        if (x === false) return '0';
        if (x === null || x === undefined) return '';
        if (typeof x === 'number' && !Number.isInteger(x)) return String(Math.round(x * 100) / 100);
        return String(x);
    }
    const AIDES = {
        vrai: (x) => !!x,
        texte,
        modulo: (a, b) => { a = Number(a); b = Number(b); return a % b; },   // comme fmod en C++
        hasard: (a, b) => { a = Math.ceil(Number(a)); b = Math.floor(Number(b)); if (a > b) [a, b] = [b, a]; return a + Math.floor(Math.random() * (b - a + 1)); },
    };
    const ROUES = { forward: [1, 1], backward: [-1, -1], turn_left: [-1, 1], turn_right: [1, -1] };

    // ---------- Execution d'un programme ----------
    const ARRET = { arret: true };
    let execution = null;
    function console_(texte, classe) { if (window.consoleAjouterLigne) window.consoleAjouterLigne(texte, classe); }

    function creerExecution(code) {
        const run = { actif: true, gestionnaires: [], enCours: new Set(), attentes: new Set(), debut: horloge.t };
        // Attentes sur l'horloge de simulation (pas sur setTimeout) : voir la boucle d'animation.
        const dormir = (ms) => new Promise(res => {
            const a = { t: horloge.t + Math.max(0, Number(ms) || 0) / 1000 };
            a.fin = () => { run.attentes.delete(a.fin); const i = horloge.attentes.indexOf(a); if (i >= 0) horloge.attentes.splice(i, 1); res(); };
            horloge.attentes.push(a);
            run.attentes.add(a.fin);
        }).then(() => { if (!run.actif) throw ARRET; });
        const verifier = () => { if (!run.actif) throw ARRET; };
        const borne = (p) => Math.max(-100, Math.min(100, Number(p) || 0)) / 100 * RPM_100;
        const fixer = (g, d) => { robot.cibleG = borne(g); robot.cibleD = borne(d); };
        // Scene a lutins (scene.js, extension « Scène ») : son pilote suit l'horloge du simulateur.
        const scene = window.EB_scene ? window.EB_scene.creerPilote({ dormir, verifier }) : null;
        // IA (ia_mbot1.js) : resultats de la fenetre IA (camera, micro, QR codes) et chapeaux « lorsque l'IA reconnait ».
        const ia = window.EB_ia ? window.EB_ia.creerPilote({ dormir, verifier }) : null;

        const R = Object.assign({}, AIDES, {
            sur(evenement, cle, fn) {
                if (evenement === 'scene') { if (scene) scene.sur(cle, fn); }
                else if (evenement === 'ia') { if (ia) ia.sur(cle, fn); }
                else run.gestionnaires.push({ evenement, cle, fn });
            },
            scene,
            ia,
            pas: () => (scene ? scene.pas() : dormir(0)),
            attendre: (s) => dormir(Number(s) * 1000),

            // --- deplacements (vitesses en %) ---
            async bouger(sens, v, t) {
                verifier();
                const [g, d] = ROUES[sens];
                fixer(g * Number(v), d * Number(v));
                if (t !== null && t !== undefined) { await dormir(Number(t) * 1000); fixer(0, 0); }
            },
            roues: (g, d) => { verifier(); fixer(g, d); },
            moteur(port, v) { verifier(); if (port === 'M1') robot.cibleG = borne(v); else robot.cibleD = borne(v); },

            // --- capteurs (tous les ports lisent le meme capteur simule) ---
            distance: () => mesureUltrasons(),
            capteurLigne: (port, cote) => surLigne(cote),
            ligne: () => valeurLigne(),
            lumiere: () => Number($('r-lumiere').value),
            bouton: () => boutonEnfonce,
            telecommande: (code) => toucheIR === Number(code),
            chrono: () => Math.round((horloge.t - run.debut) * 100) / 100,
            razChrono() { run.debut = horloge.t; },

            // --- ports RJ25 : rien n'est branche dans le simulateur ---
            portAnalogique: () => 0,
            portNumerique: () => false,
            portEcrire(port, broche, etat) { sortiesPorts[port + '.' + broche] = etat; },

            // --- LED, son, console ---
            led: poserLed,
            async son(f, t) { verifier(); jouerFrequence(Number(f), Number(t)); await dormir(Number(t) * 1000); },
            print: (t) => console_('[simulation] ' + t, 'robot'),
        });

        const api = {
            run,
            demarrer() {
                let preparer;
                try {
                    preparer = new Function('R', 'V', 'FN', '"use strict";\n' + code);
                } catch (e) {
                    console_('Le programme n\'a pas pu être préparé : ' + e.message, 'err');
                    return false;
                }
                try { preparer(R, {}, {}); } catch (e) { console_('Erreur au démarrage : ' + e.message, 'err'); return false; }
                const tache = fn => fn().catch(e => {
                    if (e === ARRET) return;
                    console_('Erreur dans le programme : ' + (e && e.message ? e.message : e), 'err');
                });
                for (const g of run.gestionnaires) {
                    run.enCours.add(g);
                    tache(g.fn).finally(() => run.enCours.delete(g));
                }
                if (scene) tache(() => scene.demarrer(tache));   // clics, touches et contacts de la scene
                if (ia) tache(() => ia.demarrer(tache));         // classes reconnues par l'IA
                return true;
            },
            arreter() {
                run.actif = false;
                if (scene) scene.arreter();
                if (ia) ia.arreter();
                for (const fin of Array.from(run.attentes)) fin();
                fixer(0, 0);
                arreterSon();
            },
        };
        return api;
    }

    function lancer(code) {
        arreter();
        ledsRobot.forEach((_, i) => { ledsRobot[i] = [0, 0, 0]; }); majLeds();
        execution = creerExecution(code);
        window.simuEnCours = true;
        if (!execution.demarrer()) arreter();
        else console_('Simulation lancée.', 'info');
    }
    function arreter() {
        if (execution) { execution.arreter(); execution = null; console_('Simulation arrêtée.', 'info'); }
        window.simuEnCours = false;
    }

    // ---------- Boucle d'animation et horloge de simulation ----------
    // Le temps avance par pas de 5 ms (temps reel, une seconde au plus par image). Apres chaque pas, les attentes
    // du programme arrivees a echeance sont reveillees, et le programme s'execute jusqu'a sa prochaine attente avant
    // le pas suivant (une « macro-tache » laisse se terminer tout ce qui a ete reveille). Le programme voit donc ses
    // capteurs toutes les 5 ms, meme si l'affichage ralentit (onglet en arriere-plan, ordinateur charge) :
    // la simulation reste juste, elle va seulement moins vite a l'ecran.
    const canal = new MessageChannel(), suites = [];
    canal.port1.onmessage = () => { const s = suites.shift(); if (s) s(); };
    const macrotache = () => new Promise(r => { suites.push(r); canal.port2.postMessage(0); });
    let precedent = performance.now(), compteurMesures = 0;
    async function boucle(t) {
        let reste = Math.min(1, Math.max(0, (t - precedent) / 1000));
        precedent = t;
        while (reste > 1e-6) {
            const pas = Math.min(0.005, reste);
            avancer(pas);
            horloge.t += pas; reste -= pas;
            const prets = horloge.attentes.filter(a => a.t <= horloge.t + 1e-9);
            for (const a of prets) a.fin();
            if (execution) await macrotache();
        }
        precedent = Math.max(precedent, performance.now() - 50);   // le temps passe a executer le programme n'est pas rattrape
        dessiner();
        if (++compteurMesures % 6 === 0) majMesures();
        requestAnimationFrame(boucle);
    }

    // ---------- Manipulation a la souris ----------
    let prise = null;
    const versCm = (e) => {
        const r = canevas.getBoundingClientRect();
        return [(e.clientX - r.left) / r.width * LARGEUR, (e.clientY - r.top) / r.height * HAUTEUR];
    };
    const obstacleSous = (x, y) => obstacles.slice().reverse().find(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
    canevas.addEventListener('pointerdown', (e) => {
        const [x, y] = versCm(e);
        if (edition.actif) { if (e.button === 0) poserDalle(x, y); return; }
        if (Math.hypot(x - robot.x, y - robot.y) < 10 * ECHELLE_ROBOT) prise = { cible: robot, dx: robot.x - x, dy: robot.y - y };
        else { const o = obstacleSous(x, y); if (o) prise = { cible: o, dx: o.x - x, dy: o.y - y }; }
        if (prise) { canevas.setPointerCapture(e.pointerId); canevas.classList.add('glisse'); }
    });
    canevas.addEventListener('pointermove', (e) => {
        if (edition.actif) { const [x, y] = versCm(e); edition.survol = [Math.floor(x / DALLE), Math.floor(y / DALLE)]; return; }
        if (!prise) return;
        const [x, y] = versCm(e);
        prise.cible.x = Math.max(0, Math.min(LARGEUR - (prise.cible.w || 0), x + prise.dx));
        prise.cible.y = Math.max(0, Math.min(HAUTEUR - (prise.cible.h || 0), y + prise.dy));
        if (prise.cible === robot) Object.assign(relief, { z: hauteur(robot.x, robot.y), tombe: false });   // pose a la main : a la hauteur du sol
    });
    const lacher = () => { prise = null; canevas.classList.remove('glisse'); };
    canevas.addEventListener('pointerup', lacher);
    canevas.addEventListener('pointercancel', lacher);
    canevas.addEventListener('wheel', (e) => {
        const [x, y] = versCm(e);
        if (Math.hypot(x - robot.x, y - robot.y) > 12 * ECHELLE_ROBOT) return;
        e.preventDefault();
        robot.a += (e.deltaY > 0 ? 15 : -15) * Math.PI / 180;
    }, { passive: false });
    canevas.addEventListener('pointerleave', () => { edition.survol = null; });
    canevas.addEventListener('contextmenu', (e) => {   // edition : clic droit sur une dalle posee = la tourner d'un quart de tour
        if (!edition.actif) return;
        e.preventDefault();
        const [x, y] = versCm(e), c = Math.floor(x / DALLE), r = Math.floor(y / DALLE), cell = perso.grille[r] && perso.grille[r][c];
        if (cell) { cell.rot = ((cell.rot || 0) + 1) % 4; sauverPerso(); dessinerSol(); }
    });
    canevas.addEventListener('dblclick', (e) => {
        if (edition.actif) return;
        const [x, y] = versCm(e), o = obstacleSous(x, y);
        if (o) obstacles.splice(obstacles.indexOf(o), 1);
    });
    $('btn-obstacle').addEventListener('click', () => {
        const o = { x: 90, y: 20, w: 20, h: 20 };
        if (Math.hypot(robot.x - 100, robot.y - 30) < 25) o.y = 105;
        obstacles.push(o);
    });
    $('btn-replacer').addEventListener('click', replacer);

    // ---------- Editeur de piste en dalles (« Ma piste ») ----------
    // « Modifier la piste » : grille sur la vue de dessus et palette des dalles en dessous. Choisir une dalle, cliquer une
    // case pour la poser (elle remplace celle qui s'y trouve) ; « Pivoter » tourne la dalle choisie, clic droit sur une
    // dalle posee la tourne ; « Gomme » retire ; « Départ ici » prend la position actuelle du robot comme depart.
    const edition = { actif: false, type: 'droite', rot: 0, gomme: false, survol: null };
    const palette = $('palette-dalles');
    function vignettes() {
        palette.textContent = '';
        for (const [cle, d] of Object.entries(DALLES)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'vignette-dalle' + (cle === edition.type && !edition.gomme ? ' choisie' : '');
            b.title = d.nom; b.setAttribute('aria-label', d.nom);
            b.setAttribute('aria-pressed', String(cle === edition.type && !edition.gomme));
            const cv = document.createElement('canvas');
            cv.width = cv.height = 50;
            const c = cv.getContext('2d');
            c.scale(2, 2); c.fillStyle = FOND_PISTE; c.fillRect(0, 0, DALLE, DALLE);
            dessinerDalle(c, { type: cle, rot: edition.rot });
            b.appendChild(cv);
            b.addEventListener('click', () => { edition.type = cle; edition.gomme = false; vignettes(); });
            palette.appendChild(b);
        }
        $('outil-gomme').classList.toggle('choisi', edition.gomme);
        $('outil-gomme').setAttribute('aria-pressed', String(edition.gomme));
    }
    function poserDalle(x, y) {
        const c = Math.floor(x / DALLE), r = Math.floor(y / DALLE);
        if (c < 0 || r < 0 || c >= COLONNES || r >= RANGEES) return;
        perso.grille[r][c] = edition.gomme ? null : { type: edition.type, rot: edition.rot };
        sauverPerso(); dessinerSol();
    }
    function dessinerEdition() {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 85, 1, 0.7)'; ctx.lineWidth = 0.3; ctx.setLineDash([1, 1]);
        for (let x = DALLE; x < LARGEUR; x += DALLE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HAUTEUR); ctx.stroke(); }
        for (let y = DALLE; y < HAUTEUR; y += DALLE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LARGEUR, y); ctx.stroke(); }
        ctx.setLineDash([]);
        if (edition.survol) {
            const [c, r] = edition.survol;
            ctx.translate(c * DALLE, r * DALLE);
            if (edition.gomme) { ctx.fillStyle = 'rgba(224, 49, 49, 0.25)'; ctx.fillRect(0, 0, DALLE, DALLE); }
            else { ctx.globalAlpha = 0.55; ctx.fillStyle = FOND_PISTE; ctx.fillRect(0, 0, DALLE, DALLE); dessinerDalle(ctx, { type: edition.type, rot: edition.rot }); ctx.globalAlpha = 1; }
            ctx.strokeStyle = '#ff5501'; ctx.lineWidth = 0.6; ctx.strokeRect(0, 0, DALLE, DALLE);
        }
        ctx.restore();
    }
    function entrerEdition() {
        if (window.vue3dTest && window.vue3dTest.etat().actif) $('btn-vue3d').click();   // l'edition se fait vue de dessus
        if (piste !== 'perso') {
            if (!perso.grille.some(r => r.some(Boolean))) {   // premiere fois : on part de la piste du concours
                perso.grille = copieGrille(GRILLE_CONCOURS); perso.depart = PISTES.puzzle.depart.slice(); sauverPerso();
            }
            chargerPiste('perso'); choix.value = 'perso';
        }
        edition.actif = true;
        $('editeur-piste').hidden = false; $('btn-editer-piste').hidden = true;
        vignettes();
    }
    function sortirEdition() {
        edition.actif = false; edition.survol = null;
        $('editeur-piste').hidden = true; $('btn-editer-piste').hidden = false;
    }
    $('btn-editer-piste').addEventListener('click', entrerEdition);
    $('outil-terminer').addEventListener('click', sortirEdition);
    $('outil-pivoter').addEventListener('click', () => { edition.rot = (edition.rot + 1) % 4; vignettes(); });
    $('outil-gomme').addEventListener('click', () => { edition.gomme = !edition.gomme; vignettes(); });
    $('outil-depart').addEventListener('click', () => {
        perso.depart = [Math.round(robot.x * 10) / 10, Math.round(robot.y * 10) / 10, Math.round(robot.a * 180 / Math.PI)];
        sauverPerso();
        console_('Départ de « Ma piste » : position actuelle du robot.', 'info');
    });
    $('outil-vide').addEventListener('click', () => {
        if (!confirm('Retirer toutes les dalles de « Ma piste » ?')) return;
        perso.grille = grilleVide(); sauverPerso(); dessinerSol();
    });
    $('outil-concours').addEventListener('click', () => {
        if (!confirm('Remplacer « Ma piste » par la piste du concours ?')) return;
        perso.grille = copieGrille(GRILLE_CONCOURS); perso.depart = PISTES.puzzle.depart.slice(); sauverPerso(); dessinerSol(); replacer();
    });

    // Curseurs « Largeur de la piste » et « Échelle du robot »
    function curseur(id, cle, valeur, format, appliquer) {
        const champ = $(id), affichage = $(id + '-val');
        champ.value = valeur;
        const maj = () => { affichage.textContent = format(Number(champ.value)); };
        champ.addEventListener('input', () => {
            maj(); appliquer(Number(champ.value));
            try { localStorage.setItem(cle, champ.value); } catch (e) { /* navigation privee */ }
        });
        maj();
    }
    curseur('largeur-piste', 'mbot1_largeur_ligne', LARGEUR_LIGNE, v => v.toLocaleString('fr-FR'), v => { LARGEUR_LIGNE = v; dessinerSol(); });
    curseur('echelle-robot', 'mbot1_echelle_robot', ECHELLE_ROBOT, v => '×' + v.toLocaleString('fr-FR'), v => { ECHELLE_ROBOT = v; });
    $('voir-capteurs').addEventListener('change', (e) => { voirCapteurs = e.target.checked; });

    const choix = $('choix-piste');
    for (const [cle, p] of Object.entries(PISTES)) {
        const o = document.createElement('option'); o.value = cle; o.textContent = p.nom; choix.appendChild(o);
    }
    let pisteMemo = 'ovale';
    try { pisteMemo = localStorage.getItem('mbot1_piste') || 'ovale'; } catch (e) { /* navigation privee */ }
    chargerPiste(pisteMemo);
    choix.value = piste;
    choix.addEventListener('change', () => { if (edition.actif && choix.value !== 'perso') sortirEdition(); chargerPiste(choix.value); });
    requestAnimationFrame(boucle);

    window.Simulateur = {
        lancer, arreter, chargerPiste, AIDES, ROUES, ARRET,
        // « Ma piste » enregistree avec le programme (app.js) : null si une autre piste est choisie
        exporterPiste: () => (piste === 'perso' ? { grille: copieGrille(perso.grille), depart: perso.depart.slice() } : null),
        importerPiste(m) {
            if (!m || !grilleValide(m.grille)) return false;
            perso.grille = copieGrille(m.grille);
            if (Array.isArray(m.depart) && m.depart.length === 3) perso.depart = m.depart.map(Number);
            sauverPerso(); chargerPiste('perso'); choix.value = 'perso';
            return true;
        },
        enCours: () => !!execution,
        // pour les tests (console du navigateur) : etat du robot et des capteurs
        // t : temps de simulation (s), utilise par les exercices pas a pas (exercices.js)
        etat: () => ({ t: horloge.t, x: robot.x, y: robot.y, angle: robot.a * 180 / Math.PI, vitesseG: robot.rpmG / RPM_100 * 100, vitesseD: robot.rpmD / RPM_100 * 100,
                       distance: mesureUltrasons(), ligne: valeurLigne(), leds: ledsRobot.map(l => l.slice()), ports: Object.assign({}, sortiesPorts) }),
        placer: (x, y, a) => { Object.assign(robot, { x, y, a: a * Math.PI / 180 }); Object.assign(relief, { z: hauteur(x, y), tombe: false }); },
        relief: () => Object.assign({}, relief),
        // Pour la vue 3D (vue3d.js) : sol dessine, relief et etat du robot, en cm (x vers la droite, y vers le bas, z vers le haut).
        vue3d: {
            fond, LARGEUR, HAUTEUR, ECH, CORPS, ROUE_D, ENTRAXE, photo, PHOTO, LEDS_PHOTO,
            version: () => versionSol,
            piste: () => piste,
            bascules: listeBascules,
            fondSol: () => (avecPont ? fondDessous : fond),     // sol vu en 3D : sans les tabliers des ponts
            fondPont: () => (avecPont ? fondDessus : fond),     // dessus des tabliers
            ponts() {
                const p = PISTES[piste], liste = [];
                if (p && p.grille) p.grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
                    if (cell && DALLES[cell.type] && DALLES[cell.type].pont) liste.push({ c, r, rot: cell.rot || 0, h: DALLES[cell.type].h() });
                }));
                return liste;
            },
            PIVOT_BASCULE, DALLE,
            hauteurFixe,
            obstacles: () => obstacles,
            leds: () => ledsRobot,
            echelle: () => ECHELLE_ROBOT,
            robot: () => ({ x: robot.x, y: robot.y, a: robot.a, z: relief.z, tangage: relief.tangage, tombe: relief.tombe }),
        },
    };
})();
