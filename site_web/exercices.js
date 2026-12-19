// exercices.js — moteur des exercices pas à pas du mBot1 (19/12/2026, repris de l'éditeur mBot2, lui-même repris du
// Maqueen ; même apparence, maquette validée par l'utilisateur). Les exercices sont dans exercices_mbot1.js. Adapté au
// mBot1 : suiveur de ligne lu comme un nombre (0 à 3, 3 = aucun capteur sur la ligne), vitesses des roues en %,
// vérification « s'arrêter sur la ligne » (pas de capteur de couleur), onglet « Piste » remis devant la scène.
// Ce fichier contient :
//   - la fenêtre de liste (niveaux 5e, 4e, 3e, étoiles, exercices ouverts l'un après l'autre, prénom de l'élève) ;
//   - le panneau « Mission » (consigne, indices, question, solution, validation automatique) ;
//   - trois vérifications : blocs posés (règle), question à choix, comportement du robot dans le simulateur ;
//   - la progression, enregistrée dans le navigateur (prénom seulement, pas de nom de famille), exportable.
// Le moteur LIT les blocs (window.workspace) et l'état du simulateur ; il ne change les blocs que pour poser les blocs
// de départ ou la solution d'un exercice.
(function () {
    'use strict';
    const CLE = 'mbot1_exercices_v1';
    const $ = id => document.getElementById(id);
    const ws = () => window.workspace;
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const etoiles = n => '★'.repeat(n) + '☆'.repeat(3 - n);
    const TYPES = { blocs: 'blocs', question: 'question', simulation: 'simulation' };

    // ---------------------------------------------------------------- progression (localStorage)
    function lire() {
        try {
            const d = JSON.parse(localStorage.getItem(CLE) || 'null');
            if (d && typeof d === 'object') return Object.assign({ profil: 'Élève', libre: false, profils: {} }, d);
        } catch (e) { /* données illisibles : on repart de zéro */ }
        return { profil: 'Élève', libre: false, profils: {} };
    }
    let donnees = lire();
    const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch (e) { /* navigation privée */ } };
    const profil = () => (donnees.profils[donnees.profil] = donnees.profils[donnees.profil] || { faits: {} });
    const fait = id => profil().faits[id];

    // ---------------------------------------------------------------- exercices
    const niveaux = () => (window.EXERCICES_MBOT1 && window.EXERCICES_MBOT1.niveaux) || [];
    const plat = () => niveaux().flatMap(n => n.exercices.map(e => Object.assign({ niveau: n }, e)));
    const exo = id => plat().find(e => e.id === id);
    const accessible = i => donnees.libre || i === 0 || !!fait(plat()[i - 1].id);
    const blocsDe = d => (Array.isArray(d) ? { blocks: d } : d || { blocks: [] });

    // ---------------------------------------------------------------- lecture des blocs
    const blocs = () => (ws() ? ws().getAllBlocks(false).filter(b => !b.isInsertionMarker()) : []);
    function correspond(b, s) {
        if (typeof s === 'string') s = { bloc: s };
        if (s.bloc && ![].concat(s.bloc).includes(b.type)) return false;
        if (!b.isEnabled()) return false;
        if (s.champ) for (const [nom, v] of Object.entries(s.champ)) if (String(b.getFieldValue(nom)).toLowerCase() !== String(v).toLowerCase()) return false;
        if (s.dans && !s.dans.includes(b.getRootBlock().type)) return false;
        if (s.ancetre) {
            const types = [].concat(s.ancetre);
            let trouve = false;
            for (let p = b.getParent(); p; p = p.getParent()) if (types.includes(p.type)) { trouve = true; break; }
            if (!trouve) return false;
        }
        if (s.entrees) for (const [nom, v] of Object.entries(s.entrees)) {
            const cible = b.getInputTargetBlock(nom);
            if (!cible || cible.type !== 'math_number' || Number(cible.getFieldValue('NUM')) !== Number(v)) return false;
        }
        if (s.contient) {
            const fils = b.getDescendants(false).filter(x => x !== b);
            for (const sous of [].concat(s.contient)) if (!fils.some(d => correspond(d, sous))) return false;
        }
        return true;
    }
    function regleOk(r) {
        if (!r) return false;
        if (r.tous) return r.tous.every(regleOk);
        if (r.ou) return r.ou.some(regleOk);
        if (r.simu) return !!(session && session.simuOk);
        return blocs().filter(b => correspond(b, r)).length >= (r.min || 1);
    }
    const regleSimu = r => !r ? null : r.simu ? r.simu : (r.tous || r.ou || []).map(regleSimu).find(Boolean) || null;

    // ---------------------------------------------------------------- observation du simulateur
    // Toutes les 100 ms (temps réel) pendant une simulation : position, virages, capteurs. Le temps est celui de la
    // simulation (Simulateur.etat().t), qui ne dépend pas de la vitesse de l'ordinateur.
    let trace = null, dejaEnCours = false;
    function observer() {
        if (!session || session.valide || !regleSimu(exo(session.id).regle)) return;
        const S = window.Simulateur, c = regleSimu(exo(session.id).regle);
        const enCours = S.enCours();
        if (enCours && !dejaEnCours) {
            const e = S.etat();
            trace = { x0: e.x, y0: e.y, t0: e.t, maxD: 0, virage: 0, a: e.angle, parcours: 0, x: e.x, y: e.y, n: 0, surLigne: 0, arret: null };
        }
        dejaEnCours = enCours;
        if (!enCours || !trace) return;
        if (c.piste && S.vue3d.piste() !== c.piste) return;
        const e = S.etat();
        let da = e.angle - trace.a; da = ((da + 540) % 360) - 180;
        trace.virage += Math.abs(da); trace.a = e.angle;
        trace.parcours += Math.hypot(e.x - trace.x, e.y - trace.y); trace.x = e.x; trace.y = e.y;
        trace.maxD = Math.max(trace.maxD, Math.hypot(e.x - trace.x0, e.y - trace.y0));
        trace.n++; if (e.ligne !== 3) trace.surLigne++;   // 3 : aucun capteur sur la ligne
        const arrete = Math.abs(e.vitesseG) < 2 && Math.abs(e.vitesseD) < 2;   // en %
        trace.arret = arrete ? (trace.arret == null ? e.t : trace.arret) : null;
        const arretDepuis = trace.arret == null ? 0 : e.t - trace.arret;
        let ok = false;
        if (c.retour_cm != null) ok = trace.maxD >= (c.eloigne_cm || 0) && trace.virage >= (c.tour_deg || 0) &&
            Math.hypot(e.x - trace.x0, e.y - trace.y0) <= c.retour_cm && arretDepuis >= 0.5;
        else if (c.sur_ligne != null) ok = e.t - trace.t0 >= c.duree_s && trace.parcours >= (c.parcours_cm || 0) && trace.surLigne / trace.n >= c.sur_ligne;
        else if (c.arret_ligne) ok = trace.parcours >= 30 && arretDepuis >= 1 && e.ligne !== 3;   // arrêté avec un capteur sur la ligne
        if (ok) { session.simuOk = true; verifier(); }
    }
    setInterval(observer, 100);

    // ---------------------------------------------------------------- session (exercice ouvert)
    let session = null;   // { id, indices, erreurs, solution, valide, simuOk, choix }
    function poserBlocs(d) {
        const contenu = blocsDe(d);
        const etat = { blocks: { languageVersion: 0, blocks: JSON.parse(JSON.stringify(contenu.blocks)) } };
        if (contenu.variables) etat.variables = contenu.variables;
        Blockly.Events.setGroup(true);
        try { Blockly.serialization.workspaces.load(etat, ws()); } finally { Blockly.Events.setGroup(false); }
    }
    function choisirPiste(p) {
        if (!p || !window.Simulateur) return;
        if (window.Simulateur.enCours()) $('tb-lancer').click();
        const choix = $('choix-piste');
        if (choix) choix.value = p;
        window.Simulateur.chargerPiste(p);
        // Extension « Scène » : l'onglet « Piste du robot » repasse devant pour qu'on voie le robot.
        const onglet = $('onglet-piste');
        if (onglet && onglet.getAttribute('aria-selected') !== 'true' && !$('onglets-simu').hidden) onglet.click();
    }
    const programmeEnCours = () => blocs().filter(b => !b.isShadow()).length > 1;
    function ouvrir(id, sansQuestion) {
        const e = exo(id);
        if (!e) return;
        if (!sansQuestion && programmeEnCours() && !confirm('Ton programme actuel va être remplacé par celui de l\'exercice « ' + e.titre + ' ».\n(« Défaire » ou Ctrl+Z le rétablit.)')) return;
        session = { id, indices: 0, erreurs: 0, solution: false, valide: false, simuOk: false, choix: null };
        trace = null; dejaEnCours = false;
        choisirPiste(e.piste);
        poserBlocs(e.depart);
        fermerListe();
        afficherPanneau();
        verifier();
    }
    function etoilesPour(s) { return s.solution ? 1 : Math.max(1, 3 - s.indices - s.erreurs); }
    function reussir() {
        if (session.valide) return;
        session.valide = true;
        const n = etoilesPour(session), ancien = fait(session.id);
        if (!ancien || ancien.etoiles < n) profil().faits[session.id] = { etoiles: n, date: new Date().toISOString().slice(0, 10) };
        sauver();
        afficherPanneau();
        window.consoleAjouterLigne && window.consoleAjouterLigne('Exercice ' + session.id + ' réussi ' + etoiles(n) + '.', 'ok');
    }
    function verifier() {
        if (!session || session.valide) return;
        const e = exo(session.id);
        if (e.question) return;   // validé par le bouton « Vérifier »
        if (regleOk(e.regle)) reussir();
        else majEtat();
    }
    function verifierQuestion() {
        const e = exo(session.id);
        const coche = document.querySelector('#ex-panneau input[name="ex-choix"]:checked');
        if (!coche) { session.message = 'Choisis d\'abord une réponse.'; afficherPanneau(); return; }
        session.choix = Number(coche.value);
        if (session.choix === e.question.bonne) { session.message = ''; reussir(); return; }
        session.erreurs++;
        session.message = 'Ce n\'est pas cette réponse. Relis le programme, lance la simulation ou demande un indice.';
        afficherPanneau();
    }
    function voirSolution() {
        const e = exo(session.id);
        if (e.question) {
            if (!confirm('Afficher la bonne réponse ? Tu n\'auras alors qu\'une étoile.')) return;
            session.solution = true; session.choix = e.question.bonne; afficherPanneau(); return;
        }
        if (!confirm('Remplacer ton programme par la solution ? Tu n\'auras alors qu\'une étoile.')) return;
        session.solution = true;
        poserBlocs(e.solution);
        afficherPanneau();
        verifier();
    }
    function suivant() {
        const liste = plat(), i = liste.findIndex(x => x.id === session.id);
        if (liste[i + 1]) ouvrir(liste[i + 1].id, true); else { session = null; masquerPanneau(); ouvrirListe(); }
    }

    // ---------------------------------------------------------------- panneau « Mission »
    function creerPanneau() {
        let p = $('ex-panneau');
        if (p) return p;
        p = document.createElement('section');
        p.id = 'ex-panneau';
        p.setAttribute('role', 'dialog');
        p.setAttribute('aria-label', 'Exercice en cours');
        document.body.appendChild(p);
        let dec = null;   // déplacement par l'en-tête
        p.addEventListener('pointerdown', ev => {
            const entete = ev.target.closest('.ex-entete');
            if (!entete || ev.target.closest('button')) return;
            const r = p.getBoundingClientRect();
            dec = { x: ev.clientX - r.left, y: ev.clientY - r.top };
            entete.setPointerCapture(ev.pointerId);
        });
        p.addEventListener('pointermove', ev => {
            if (!dec) return;
            p.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dec.x)) + 'px';
            p.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dec.y)) + 'px';
        });
        p.addEventListener('pointerup', () => { dec = null; });
        p.addEventListener('click', ev => {
            const b = ev.target.closest('[data-act]');
            if (!b) return;
            const a = b.dataset.act;
            if (a === 'indice') { session.indices = Math.min(3, session.indices + 1); afficherPanneau(); }
            else if (a === 'verifier') verifierQuestion();
            else if (a === 'solution') voirSolution();
            else if (a === 'recommencer') { if (confirm('Reposer les blocs de départ de l\'exercice ?')) ouvrir(session.id, true); }
            else if (a === 'suivant') suivant();
            else if (a === 'liste') ouvrirListe();
            else if (a === 'reduire') p.classList.toggle('reduit');
            else if (a === 'fermer') { session = null; masquerPanneau(); }
        });
        p.addEventListener('change', ev => { if (ev.target.name === 'ex-choix' && session) { session.choix = Number(ev.target.value); session.message = ''; } });
        return p;
    }
    const masquerPanneau = () => { const p = $('ex-panneau'); if (p) p.hidden = true; };
    function texteEtat() {
        const e = exo(session.id);
        if (e.question) return '';
        const simu = regleSimu(e.regle);
        if (!simu) return 'Le contrôle se fait tout seul : pose tes blocs, la validation apparaît quand c\'est bon.';
        const blocsOk = !e.regle.tous || e.regle.tous.filter(r => !r.simu).every(regleOk);
        return (blocsOk ? '✓ Blocs en place. ' : 'Pose tes blocs, ') + 'puis lance la simulation : le comportement du robot est vérifié pendant qu\'il roule.';
    }
    function majEtat() { const el = document.querySelector('#ex-panneau .ex-attente'); if (el) el.textContent = texteEtat(); }
    function afficherPanneau() {
        const p = creerPanneau();
        if (!session) { p.hidden = true; return; }
        p.hidden = false;
        // Première ouverture : en haut à droite de la zone des blocs, pour laisser la simulation visible.
        if (!p.style.left) {
            const zone = $('blockly-wrapper').getBoundingClientRect();
            p.style.left = Math.max(8, zone.right - Math.min(340, innerWidth - 24) - 60) + 'px';
            p.style.top = (zone.top + 12) + 'px';
        }
        const e = exo(session.id), record = fait(e.id);
        const liste = plat(), dernier = liste.findIndex(x => x.id === e.id) === liste.length - 1;
        let h = '<div class="ex-entete"><span class="ex-titre">' + esc(e.id) + ' · ' + esc(e.titre) + '</span>' +
            '<button data-act="reduire" title="Réduire ou agrandir" aria-label="Réduire ou agrandir">–</button>' +
            '<button data-act="fermer" title="Fermer l\'exercice" aria-label="Fermer l\'exercice">✕</button></div><div class="ex-corps">';
        h += '<div class="ex-niveau">' + esc(e.niveau.titre) + ' <span class="ex-type">' + esc(TYPES[e.type] || e.type) + '</span>' +
            (record ? ' <span class="ex-record" title="Meilleur résultat">' + etoiles(record.etoiles) + '</span>' : '') + '</div>';
        h += '<p class="ex-consigne">' + esc(e.consigne) + '</p>';
        if (e.question) {
            h += '<fieldset class="ex-choix"><legend class="sr-only">Réponses</legend>' + e.question.choix.map((c, i) =>
                '<label><input type="radio" name="ex-choix" value="' + i + '"' + (session.choix === i ? ' checked' : '') + (session.valide ? ' disabled' : '') + '> ' + esc(c) + '</label>').join('') + '</fieldset>';
        }
        if (session.indices) h += '<ol class="ex-indices">' + e.indices.slice(0, session.indices).map(t => '<li>' + esc(t) + '</li>').join('') + '</ol>';
        if (session.message) h += '<p class="ex-ko" role="alert">' + esc(session.message) + '</p>';
        if (session.valide) {
            h += '<p class="ex-ok" role="status">✓ Bien joué ! <span class="ex-etoiles">' + etoiles(etoilesPour(session)) + '</span>' + (session.solution ? ' (solution vue)' : '') + '</p>';
            h += '<div class="ex-boutons"><button class="ex-primaire" data-act="suivant">' + (dernier ? 'Terminer' : 'Exercice suivant ▶') + '</button>' +
                '<button data-act="recommencer">Recommencer</button><button data-act="liste">Liste</button></div>';
        } else {
            h += '<p class="ex-attente">' + esc(texteEtat()) + '</p><div class="ex-boutons">' +
                (e.question ? '<button class="ex-primaire" data-act="verifier">Vérifier</button>' : '') +
                (session.indices < e.indices.length ? '<button data-act="indice">Indice (' + session.indices + '/' + e.indices.length + ')</button>' : '') +
                (e.solution || e.question ? '<button data-act="solution">Solution</button>' : '') +
                '<button data-act="recommencer">Recommencer</button><button data-act="liste">Liste</button></div>';
        }
        p.innerHTML = h + '</div>';
    }

    // ---------------------------------------------------------------- fenêtre de liste
    function htmlListe() {
        const liste = plat();
        let h = '';
        for (const n of niveaux()) {
            h += '<h3 class="ex-niv-titre">' + esc(n.titre) + '</h3><ul class="ex-liste">';
            for (const e of n.exercices) {
                const i = liste.findIndex(x => x.id === e.id), f = fait(e.id), ouvert = accessible(i);
                h += '<li><button class="ex-ligne" data-ouvrir="' + esc(e.id) + '"' + (ouvert ? '' : ' disabled aria-disabled="true" title="Termine d\'abord l\'exercice précédent"') + '>' +
                    '<span>' + esc(e.id) + ' ' + esc(e.titre) + ' <span class="ex-type">' + esc(TYPES[e.type] || e.type) + '</span></span>' +
                    '<span class="' + (f ? 'ex-etoiles' : 'ex-verrou') + '">' + (f ? etoiles(f.etoiles) : ouvert ? '☆☆☆' : '🔒') + '</span></button></li>';
            }
            h += '</ul>';
        }
        const faits = liste.filter(e => fait(e.id)), total = faits.reduce((s, e) => s + fait(e.id).etoiles, 0);
        $('ex-progression').textContent = 'Progression : ' + faits.length + ' / ' + liste.length + ' · ' + total + ' ★';
        return h;
    }
    function ouvrirListe() {
        $('ex-prenom').value = donnees.profil;
        $('ex-libre').checked = !!donnees.libre;
        $('ex-niveaux').innerHTML = htmlListe();
        $('fenetre-exercices').classList.add('ouvert');
        const premier = document.querySelector('#ex-niveaux .ex-ligne:not([disabled])');
        if (premier) premier.focus();
    }
    function fermerListe() { $('fenetre-exercices').classList.remove('ouvert'); }

    function installer() {
        if (!$('fenetre-exercices')) return;
        $('fichier-exercices').addEventListener('click', ouvrirListe);
        $('ex-fermer').addEventListener('click', fermerListe);
        $('fenetre-exercices').addEventListener('keydown', ev => { if (ev.key === 'Escape') fermerListe(); });
        $('fenetre-exercices').addEventListener('mousedown', ev => { if (ev.target === $('fenetre-exercices')) fermerListe(); });
        $('ex-niveaux').addEventListener('click', ev => { const b = ev.target.closest('[data-ouvrir]'); if (b && !b.disabled) ouvrir(b.dataset.ouvrir); });
        // Prénom seulement (RGPD) : chaque prénom a sa propre progression sur ce navigateur.
        $('ex-prenom').addEventListener('change', ev => {
            donnees.profil = ev.target.value.trim().slice(0, 30) || 'Élève';
            ev.target.value = donnees.profil;
            sauver(); $('ex-niveaux').innerHTML = htmlListe();
        });
        $('ex-libre').addEventListener('change', ev => { donnees.libre = ev.target.checked; sauver(); $('ex-niveaux').innerHTML = htmlListe(); });
        $('ex-exporter').addEventListener('click', () => {
            const contenu = JSON.stringify({ prenom: donnees.profil, date: new Date().toISOString().slice(0, 10), faits: profil().faits }, null, 2);
            const lien = document.createElement('a');
            lien.href = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
            lien.download = 'progression_' + donnees.profil.replace(/[^\p{L}\p{N}_-]+/gu, '_') + '.json';
            document.body.appendChild(lien); lien.click(); lien.remove();
            setTimeout(() => URL.revokeObjectURL(lien.href), 2000);
        });
        $('ex-raz').addEventListener('click', () => {
            if (!confirm('Effacer la progression de « ' + donnees.profil + ' » sur ce navigateur ?')) return;
            delete donnees.profils[donnees.profil]; sauver(); $('ex-niveaux').innerHTML = htmlListe();
        });
        // Blocs modifiés : nouvelle vérification (regroupée)
        let minuterie = null;
        ws().addChangeListener(ev => {
            if (ev.isUiEvent || !session || session.valide) return;
            clearTimeout(minuterie);
            minuterie = setTimeout(verifier, 250);
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer); else installer();
    window.EB_exercices = { ouvrir, ouvrirListe, session: () => session, regleOk, exo, plat };
})();
