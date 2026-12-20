// tuto.js — visite guidee de l'editeur mBot1 (menu Aide > « Visite guidée de l'éditeur »).
// Deroulement et apparence d'EasyBloc R4 WiFi (dec. 2026), aux couleurs de l'editeur mBot : une bulle a cote de la zone
// presentee, eclairee par un cadre jaune ; la page ne reagit pas pendant la visite (rien a faire : « Suivant », ou les
// fleches du clavier). Les categories et panneaux utiles s'ouvrent seuls ; en quittant, les panneaux reviennent comme avant.
//
// Etape : titre, texte ; cible (selecteur CSS ou fonction, absent = bulle centree) ; avant() (prepare l'affichage).

const $ = (sel, racine = document) => racine.querySelector(sel);
const bouton = id => document.getElementById(id);
function categorie(nom) {
    for (const e of document.querySelectorAll('.blocklyToolboxCategoryContainer')) {
        const lib = $('.blocklyToolboxCategoryLabel', e);
        if (lib && lib.textContent.trim() === nom) return e;
    }
    return null;
}
const menuContextuel = () => { const m = $('.blocklyContextMenu'); return m && m.offsetWidth > 0 ? m : null; };
function ouvrirPanneau(idBouton) { const b = bouton(idBouton); if (b && b.classList.contains('inactif')) b.click(); }

const ETAPES_GENERAL = [
    {
        titre: 'Bienvenue',
        texte: 'Cette visite présente l\'éditeur du robot mBot1. ' +
            '« Suivant » (ou la flèche droite du clavier) passe à l\'étape d\'après, « Quitter » (ou Échap) arrête la visite ; le menu « Aide » la relance.',
    },
    {
        titre: 'Les catégories de blocs',
        texte: 'Chaque catégorie a sa couleur, et ses blocs ont la même couleur que sa puce. En haut : le début du programme, ' +
            'les boucles, la logique et le temps ; au milieu : les blocs du robot (déplacements, capteurs, LED, son, ports) ; ' +
            'en bas : variables, maths, texte et fonctions. ' +
            'Le champ « Rechercher un bloc » trouve un bloc par un mot.',
        cible: '.blocklyToolbox',
    },
    {
        titre: 'Le début du programme',
        texte: 'Un programme commence toujours par le bloc bleu « quand le programme démarre ». Un bloc posé seul, ' +
            'sans être accroché sous ce bloc, est grisé : il ne s\'exécute pas.',
        cible: () => categorie('Événements'),
        avant: () => ouvrirCategorie('Événements'),
    },
    {
        titre: 'Faire avancer le robot',
        texte: 'La catégorie Déplacements contient les blocs qui font bouger le robot. Le mBot1 n\'a pas de compteur de tours de roue : ' +
            'on règle une vitesse (en % de la puissance des moteurs) et une durée.',
        cible: () => categorie('Déplacements'),
        avant: () => ouvrirCategorie('Déplacements'),
    },
    {
        titre: 'La simulation',
        texte: 'Le robot est dessiné vu de dessus, sur une piste à l\'échelle. Les deux points à l\'avant sont les capteurs du suiveur de ligne, ' +
            'le trait pointillé bleu est le faisceau des ultrasons. Dessous, la carte mCore (LED, bouton) et la télécommande.',
        cible: '#simulator-container',
        avant: () => ouvrirPanneau('btn-vue-simu'),
    },
    {
        titre: 'Lancer la simulation',
        texte: 'Le bouton vert exécute le programme dans le simulateur. Il devient rouge « Arrêter » pendant l\'exécution.',
        cible: '#tb-lancer',
    },
    {
        titre: 'Le code C++',
        texte: 'Les blocs sont traduits en C++ pour Arduino, avec la bibliothèque MeMCore de Makeblock : c\'est ce programme qui est ' +
            'compilé puis envoyé dans la carte mCore. Le bouton « Code » l\'affiche ou le masque.',
        cible: '#code-container',
        avant: () => ouvrirPanneau('btn-vue-code'),
    },
    {
        titre: 'Envoyer au vrai robot',
        texte: 'Branchez le mBot1 avec son câble USB, allumez-le, puis cliquez ici (Chrome ou Edge). Le programme est compilé, ' +
            'enregistré dans la carte et démarre tout seul : le robot peut ensuite rouler débranché.',
        cible: '#btn-envoyer',
    },
    {
        titre: 'Essayer en mode direct',
        texte: 'Le mode direct exécute le programme dans l\'ordinateur et pilote le robot par le câble, sans compiler : idéal pour ' +
            'essayer vite. Il demande le microprogramme du mode direct (celui d\'usine du mBot).',
        cible: '#tb-direct',
    },
    {
        titre: 'Enregistrer son travail',
        texte: 'Le menu Fichier enregistre le programme dans un fichier .ino (que l\'on peut rouvrir ici, ou dans l\'IDE Arduino) et propose des ' +
            'exemples. L\'éditeur garde aussi automatiquement le dernier programme dans ce navigateur. Un clic droit sur un bloc ' +
            'donne « Expliquer ce bloc ».',
        cible: '#menu-fichier-btn',
    },
    {
        titre: 'À vous de jouer',
        texte: 'Essayez les exemples du menu Fichier : tracer un carré, éviter les obstacles, suivre une ligne, piloter avec la télécommande. Bonne programmation !',
    },
];
let ETAPES = ETAPES_GENERAL;

// ---------- interface ----------
const echapper = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const panneauOuvert = id => { const b = bouton(id); return !!b && !b.classList.contains('inactif'); };
const ficheOuverte = () => { const f = bouton('aide-bloc'); return !!f && f.classList.contains('ouvert'); };
// Categorie ouverte par la visite (sa colonne de blocs s'affiche), refermee en quittant l'etape.
let aRefermer = [];
function refermerEtape() { aRefermer.splice(0).forEach(f => { try { f(); } catch (e) { /* rien */ } }); }
function ouvrirCategorie(nom) {
    const boite = window.workspace && window.workspace.getToolbox && window.workspace.getToolbox();
    if (!boite || !boite.getToolboxItems) return;
    const item = boite.getToolboxItems().find(i => i.getName && i.getName() === nom);
    if (!item) return;
    boite.setSelectedItem(item);
    aRefermer.push(() => { try { boite.clearSelection(); } catch (e) { /* rien */ } });
}

let actif = false, indice = 0, sens = 1;
let voile = null, spot = null, bulle = null, minuteur = null, etatDepart = null;

function creer() {
    voile = document.createElement('div');
    voile.id = 'tuto-voile';
    spot = document.createElement('div');
    spot.id = 'tuto-spot';
    spot.className = 'tuto-trou';
    bulle = document.createElement('div');
    bulle.id = 'tuto-bulle';
    bulle.className = 'tuto-bulle';
    bulle.setAttribute('role', 'dialog');
    bulle.setAttribute('aria-live', 'polite');
    document.body.append(voile, spot, bulle);
    // Pendant une visite, la page ne reagit pas : le voile prend tous les clics (seuls les boutons de la bulle repondent).
    voile.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); });
    voile.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
    bulle.addEventListener('click', e => {
        const b = e.target.closest('button[data-action]');
        if (!b) return;
        const action = b.dataset.action;
        if (action === 'quitter') arreter();
        else if (action === 'precedent') aller(indice - 1, -1);
        else if (action === 'suivant') { if (indice >= ETAPES.length - 1) arreter(); else aller(indice + 1, 1); }
    });
}

function cibleDe(etape) {
    if (!etape.cible) return null;
    try {
        const c = typeof etape.cible === 'function' ? etape.cible() : $(etape.cible);
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? c : null;
    } catch (erreur) {
        return null;
    }
}

function placer() {
    if (!actif) return;
    const c = cibleDe(ETAPES[indice]);
    const vw = window.innerWidth, vh = window.innerHeight;
    bulle.style.maxHeight = (vh - 16) + 'px';
    if (!c) {
        spot.style.display = 'none';
        voile.classList.add('sombre');
        bulle.style.left = Math.max(8, (vw - bulle.offsetWidth) / 2) + 'px';
        bulle.style.top = Math.max(8, (vh - bulle.offsetHeight) / 3) + 'px';
        return;
    }
    voile.classList.remove('sombre');      // l'ombre du cadre eclaire assombrit le reste
    const r = c.getBoundingClientRect();
    const marge = r.height < 40 ? 3 : 6;
    const x = Math.max(0, r.left - marge), y = Math.max(0, r.top - marge);
    const l = Math.min(vw - x, r.width + 2 * marge), h = Math.min(vh - y, r.height + 2 * marge);
    Object.assign(spot.style, { display: 'block', left: x + 'px', top: y + 'px', width: l + 'px', height: h + 'px' });
    const bw = bulle.offsetWidth, bh = bulle.offsetHeight, e = 14;
    // A cote de la zone eclairee, du cote ou il y a la place (droite, gauche, dessous, dessus) ; sur la zone sinon.
    const centreY = Math.min(Math.max(8, r.top), vh - bh - 8), centreX = Math.min(Math.max(8, r.left), vw - bw - 8);
    // Categorie ouverte : la bulle se place a droite de sa colonne de blocs, pour ne pas la cacher.
    let droite = x + l;
    if (c.closest && c.closest('.blocklyToolbox')) {
        const volet = [...document.querySelectorAll('.blocklyFlyout')].map(f => f.getBoundingClientRect()).find(q => q.width > 0 && q.height > 0);
        if (volet) droite = Math.max(droite, volet.right);
    }
    const essais = [[droite + e, centreY], [x - bw - e, centreY], [centreX, y + h + e], [centreX, y - bh - e]];
    let pos = null;
    for (const [px, py] of essais) {
        if (px >= 8 && py >= 8 && px + bw <= vw - 8 && py + bh <= vh - 8) { pos = [px, py]; break; }
    }
    if (!pos) pos = [Math.max(8, Math.min(r.left + 16, vw - bw - 8)), Math.max(8, Math.min(r.top + 16, vh - bh - 8))];
    bulle.style.left = pos[0] + 'px';
    bulle.style.top = pos[1] + 'px';
}

function contenu(i) {
    const etape = ETAPES[i], n = ETAPES.length;
    const points = ETAPES.map((_, k) => '<span class="tuto-point' + (k < i ? ' fait' : k === i ? ' ici' : '') + '"></span>').join('');
    bulle.innerHTML =
        '<div class="tuto-etape">Visite guidée · ' + (i + 1) + ' / ' + n + '</div>' +
        '<h2 id="tuto-titre"></h2>' +
        '<p id="tuto-texte"></p>' +
        '<div class="tuto-points" aria-hidden="true">' + points + '</div>' +
        '<div class="tuto-boutons">' +
        (i > 0 ? '<button type="button" data-action="precedent">◀ Précédent</button>' : '') +
        '<span class="espace"></span>' +
        '<button type="button" class="lien" data-action="quitter">Quitter</button>' +
        '<button type="button" class="principal" data-action="suivant">' + echapper(i === n - 1 ? 'Terminer' : 'Suivant') + ' ▶</button>' +
        '</div>';
    $('#tuto-titre', bulle).textContent = etape.titre;
    $('#tuto-texte', bulle).textContent = etape.texte;
}

function aller(i, direction) {
    if (i < 0 || i >= ETAPES.length) return;
    sens = direction || 1;
    refermerEtape();
    indice = i;
    const etape = ETAPES[i];
    try { if (etape.avant) etape.avant(); } catch (erreur) { /* l'etape s'affiche quand meme */ }
    contenu(i);
    // Les panneaux mettent un instant a s'ouvrir : on place la bulle apres leur mise en page. Une zone absente fait
    // sauter l'etape, dans le sens de la visite.
    setTimeout(() => {
        if (indice !== i || !actif) return;
        const c = cibleDe(etape);
        if (etape.cible && !c) {
            const j = i + sens;
            if (j >= 0 && j < ETAPES.length) { aller(j, sens); return; }
        }
        placer();
        const b = $('button.principal', bulle); if (b) b.focus();
    }, 180);
    placer();
    setTimeout(placer, 450);
}

function demarrer(parcours) {
    if (actif) return;
    ETAPES = parcours || ETAPES_GENERAL;
    if (!voile) creer();
    etatDepart = ['btn-vue-console', 'btn-vue-simu', 'btn-vue-code'].map(id => [id, panneauOuvert(id)]);
    actif = true;
    document.body.classList.add('tuto-actif');
    voile.style.display = bulle.style.display = 'block';
    minuteur = setInterval(placer, 400);
    aller(0, 1);
}

function arreter() {
    if (!actif) return;
    actif = false;
    clearInterval(minuteur);
    refermerEtape();
    // Les panneaux ouverts par la visite se referment ; ceux que l'eleve avait ouverts restent.
    (etatDepart || []).forEach(([id, ouvertAvant]) => {
        const b = bouton(id);
        if (b && !ouvertAvant && !b.classList.contains('inactif')) b.click();
    });
    document.body.classList.remove('tuto-actif');
    voile.style.display = spot.style.display = bulle.style.display = 'none';
}

// Seule entree : menu Aide. (Re)demarre toujours la visite depuis le debut.
bouton('aide-visite').addEventListener('click', () => { arreter(); demarrer(ETAPES_GENERAL); });
window.addEventListener('resize', placer);
// Clavier pendant une visite : fleches pour avancer et reculer.
document.addEventListener('keydown', e => {
    if (!actif) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); if (indice < ETAPES.length - 1) aller(indice + 1, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); aller(indice - 1, -1); }
}, true);
// Echap arrete la visite, sauf s'il sert a fermer autre chose (menu contextuel, fenetre d'aide).
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !actif) return;
    if (menuContextuel() || ficheOuverte()) return;
    arreter();
}, true);
window.tutoTest = { cibleDe, demarrer, arreter, aller, ETAPES_GENERAL, etat: () => ({ actif, indice }) };
