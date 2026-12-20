// ia_mbot1.js — liaison entre la fenetre IA reprise d'EasyBloc micro:bit (ia.js, ia-immediat.js, ia-son-immediat.js,
// copies sans changement de fond) et l'editeur mBot1 (dec. 2026).
//
// Le navigateur reconnait (camera ou micro de l'ordinateur) ; seul le NOM de la classe part vers le programme, en une
// ligne de texte « IA:<vision|son|qr>:<classe>:<confiance 0-100>\n », renvoyee toutes les 500 ms :
//   - simulation et mode direct (le programme tourne dans le navigateur) : ia.js appelle window.simu_uartPousser ;
//     la ligne est rangee ici (EB_ia) et lue par le pilote IA du programme (R.ia, creerPilote) ;
//   - robot programme par « Envoyer au robot » : ia.js appelle window.ecrireSerie (televersement.js), qui ecrit la
//     ligne sur le cable USB tant que la console du robot est ouverte ; le programme C++ la lit (_ia_traiter, blocs.js).
// Un resultat de plus de 1,5 s est oublie (navigateur ferme, cable debranche), comme sur micro:bit.
// Charge AVANT blocs.js (slugIA sert au menu des classes) et avant les modules ia*.js (window.tr).

(function () {
    'use strict';

    // ---------- fonctions attendues par les modules IA du micro:bit ----------
    // Textes : l'editeur mBot1 est en francais seulement ; tr remplace juste les {variables}.
    if (typeof window.tr !== 'function') {
        window.tr = (texte, vars) => String(texte).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? vars[k] : m));
    }
    /** Nom de classe -> identifiant sur : "Chat noir !" devient "chat_noir" (comme le micro:bit). */
    window.slugIA = function (texte) {
        const s = String(texte == null ? '' : texte).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return s || 'x';
    };
    // Pas de mode administrateur sur mBot1 : la case « Afficher les onglets Modèle Teachable Machine » est toujours proposee.
    if (typeof window.modeAdminActif !== 'function') window.modeAdminActif = () => true;

    // ---------- resultats recus (simulation et mode direct) ----------
    const GENRES = ['vision', 'son', 'qr'];
    const OUBLI_MS = 1500;
    const recu = {};
    for (const g of GENRES) recu[g] = { classe: '', proba: 0, t: 0 };
    let tampon = '';

    function lireLigne(ligne) {
        const champs = ligne.trim().split(':');
        if (champs.length < 3 || champs[0] !== 'IA' || !GENRES.includes(champs[1])) return;
        const genre = champs[1];
        let classe = champs[2], proba = champs[3];
        if (genre === 'qr' && champs.length > 4) { classe = champs.slice(2, -1).join(':'); proba = champs[champs.length - 1]; }
        const p = parseInt(proba, 10);
        recu[genre] = { classe: classe || '', proba: Number.isFinite(p) ? p : 100, t: performance.now() };
    }
    window.simu_uartPousser = function (texte) {
        tampon += String(texte);
        if (tampon.length > 400 && tampon.indexOf('\n') < 0) tampon = '';
        let i;
        while ((i = tampon.indexOf('\n')) >= 0) { lireLigne(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }
    };
    /** Resultat encore valable d'un genre, ou null. */
    function actuel(genre) {
        const r = recu[genre];
        return r && r.classe && performance.now() - r.t <= OUBLI_MS ? r : null;
    }

    /**
     * Pilote IA d'un programme (simulateur.js et direct.js, comme la scene) : blocs « l'IA reconnaît… », « classe
     * reconnue », « confiance », QR codes, camera et micro, et chapeaux « lorsque l'IA reconnaît … ». Les changements de
     * classe sont guettes toutes les 50 ms ; un chapeau deja en cours n'est pas relance (comme un evenement Scratch).
     */
    function creerPilote({ dormir, verifier }) {
        const gestionnaires = [];
        const dernier = { vision: '', son: '', qr: '' };
        let qrDernier = '', actif = true;
        const p = {
            sur(cle, fn) { gestionnaires.push({ cle, fn, enCours: false }); },
            classe(genre) { verifier(); const r = actuel(genre); return r ? r.classe : ''; },
            est(genre, slug) { return p.classe(genre) === slug; },
            confiance(genre) { verifier(); const r = actuel(genre); return r ? r.proba : 0; },
            qrVu() { return p.classe('qr') !== ''; },
            qrTexte() { const c = p.classe('qr'); if (c) qrDernier = c; return qrDernier; },
            async capteur(type, allumer) {
                verifier();
                if (typeof window.iaCommandeProgramme !== 'function') return;
                try {
                    const message = await window.iaCommandeProgramme(type, !!allumer);
                    if (message && window.consoleAjouterLigne) window.consoleAjouterLigne('— IA : ' + message + ' —', 'info');
                } catch (e) { /* fenetre IA indisponible */ }
            },
            demarrer(tache) {
                if (!gestionnaires.length) return Promise.resolve();
                const lancer = cle => {
                    for (const g of gestionnaires) {
                        if (g.cle !== cle || g.enCours) continue;
                        g.enCours = true;
                        tache(g.fn).finally(() => { g.enCours = false; });
                    }
                };
                return (async () => {
                    while (actif) {
                        for (const genre of GENRES) {
                            const r = actuel(genre), c = r ? r.classe : '';
                            if (c === dernier[genre]) continue;
                            dernier[genre] = c;
                            if (genre === 'qr') { if (c) { qrDernier = c; lancer('qr'); } }
                            else if (c) lancer(genre + ':' + c);
                        }
                        await dormir(50);
                    }
                })();
            },
            arreter() { actif = false; },
        };
        return p;
    }

    window.EB_ia = { creerPilote, actuel, lireLigne, GENRES };

    // ---------- fenetre IA : ouverture par le bouton « IA » de la barre, fermeture, aide ----------
    const AIDE = [
        ['1. Apprendre à l\'IA (onglet « IA »)', [
            'Choisissez ce que l\'IA doit reconnaître : objets ou images, signes de la main, positions des bras, sons ou mots.',
            'Allumez la caméra (ou le micro), puis donnez des exemples à chaque classe : « Une photo », « Plusieurs photos » ou « Enregistrer » pour les sons. Renommez les classes : « Avance », « Stop »…',
            'Chaque exemple compte aussitôt : « ▶ Démarrer » dès que 2 classes ont des exemples. Les images et les sons restent dans l\'ordinateur ; seul un résumé chiffré est gardé, enregistré avec votre programme (.ino).',
            '« Exporter le modèle » / « Importer un modèle » : fichier .ebia, compatible avec EasyBloc micro:bit.']],
        ['2. Ou charger un modèle Teachable Machine', [
            'Cochez « Afficher les onglets Modèle Teachable Machine », puis collez l\'adresse du modèle exporté (Tensorflow.js) ou choisissez ses 3 fichiers.']],
        ['3. Programmer', [
            'Catégorie « IA » : « lorsque l\'IA reconnaît <classe> », « l\'IA reconnaît … », « classe reconnue par l\'IA », « confiance de l\'IA », les blocs QR code, et « allumer / éteindre la caméra ou le micro ».',
            'Le seuil de confiance (en bas de la fenêtre) : en dessous, aucune classe n\'est retenue.']],
        ['4. Simulation, mode direct ou robot programmé', [
            'Simulation et mode direct : lancez le programme et démarrez la reconnaissance ; les classes reconnues pilotent le robot.',
            'Robot programmé (« Envoyer au robot ») : laissez le câble USB branché et la console du robot ouverte (elle s\'ouvre après l\'envoi), cliquez sur « Envoyer au robot » en bas de la fenêtre IA puis démarrez la reconnaissance. L\'ordinateur reconnaît, le robot reçoit seulement le nom de la classe.',
            'Le résultat est renvoyé deux fois par seconde ; un résultat de plus de 1,5 s est oublié (câble débranché, navigateur fermé).']],
        ['Limites', [
            'Chrome ou Edge conseillé. La caméra et le micro ne s\'allument qu\'après un clic, et demandent une page en localhost ou en HTTPS.',
            'Sons : la pièce doit être assez calme ; un bruit continu de plus de 1,5 s est ignoré.']],
    ];
    const echapper = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const AIDE_HTML = AIDE.map(([titre, points]) => '<h4>' + echapper(titre) + '</h4><ul>' +
        points.map(p => '<li>' + echapper(p) + '</li>').join('') + '</ul>').join('');

    function brancherFenetre() {
        const panneau = document.getElementById('ia-panneau'), bouton = document.getElementById('btn-vue-ia');
        if (!panneau || !bouton) return;
        let retour = null;
        const ouvrir = () => {
            retour = document.activeElement;
            panneau.classList.remove('replie');
            bouton.classList.remove('inactif');
            bouton.setAttribute('aria-pressed', 'true');
            const premier = panneau.querySelector('#ia-onglets .ia-onglet.actif') || panneau.querySelector('button');
            if (premier) premier.focus();
        };
        const fermer = () => {
            panneau.classList.add('replie');
            bouton.classList.add('inactif');
            bouton.setAttribute('aria-pressed', 'false');
            if (retour && retour.focus) retour.focus();
        };
        bouton.setAttribute('aria-pressed', 'false');
        bouton.addEventListener('click', () => (panneau.classList.contains('replie') ? ouvrir() : fermer()));
        const croix = document.getElementById('btn-ia-fermer');
        if (croix) croix.addEventListener('click', fermer);
        const aide = document.getElementById('btn-ia-aide');
        if (aide) aide.addEventListener('click', () => {
            if (typeof window.ouvrirAideMbot1 === 'function') window.ouvrirAideMbot1('Aide sur l\'IA', AIDE_HTML);
        });
        window.ouvrirPanneauIA = () => { if (panneau.classList.contains('replie')) ouvrir(); };
        window.fermerPanneauIA = () => { if (!panneau.classList.contains('replie')) fermer(); };
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancherFenetre);
    else brancherFenetre();
})();
