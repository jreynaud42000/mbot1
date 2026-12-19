// vue3d.js — vue en 3D de la piste et du robot (Three.js 0.160.0, embarque dans lib/three, licence MIT).
//
// La simulation reste celle de simulateur.js (memes calculs, meme horloge) : cette vue ne fait que la montrer en relief.
// Le sol est le dessin de la piste (texture), souleve aux etages et aux rampes (hauteurFixe) ; la bascule est une planche
// qui pivote ; le robot est un petit chassis surmonte de la photo vue de dessus, avec ses roues et ses LED.
// Reperes : simulateur en cm (x vers la droite, y vers le bas, z vers le haut) -> Three.js (x, y vers le haut, z) :
// X = x - 100, Y = z, Z = y - 75. Three.js n'est charge qu'au premier clic sur « Vue 3D ».
// Repris de l'editeur mBot2 (dec. 2026) : robot adapte au mBot1 (photo l'avant en haut, 2 LED de la carte mCore).
// Dec. 2026, repris de l'editeur Maqueen : rendu realiste du robot (maquette A : materiaux physiques, aluminium anodise,
// pneus crantes, capteur a ultrasons, LED qui brillent, contre-jour bleute), roues qui tournent et deplacement lisse
// (le robot dessine glisse vers la position calculee ; la simulation et les capteurs ne changent pas). Sans lissage si
// le systeme demande moins d'animations.

const $ = id => document.getElementById(id);
const bouton = $('btn-vue3d'), canevas3d = $('piste3d'), plat = $('piste'), aide = document.querySelector('.aide-piste');
const AIDE_PLAT = aide ? aide.textContent : '';
const AIDE_3D = 'Vue 3D : glissez pour tourner autour de la piste, molette pour zoomer. Pour déplacer le robot ou un obstacle, revenez à la vue de dessus.';

let THREE = null, scene, camera, rendu, solMesh, texture, robot3d, ledsMesh = [], bascules3d = [], ponts3d = [], obstacles3d;
let actif = false, versionVue = -1, pisteVue = null, nbObstacles = -1;
let affiche = null, roues = [], dernierInstant = 0;   // robot tel qu'il est dessine (lisse) et ses roues
const moinsAnimer = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const cam = { lacet: -0.7, site: 0.85, distance: 230 };

const S = () => window.Simulateur.vue3d;
const versThree = (x, y, z) => [x - S().LARGEUR / 2, z, y - S().HAUTEUR / 2];

async function initialiser() {
    THREE = await import('./lib/three/three.module.min.js');
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#dfe3e8');
    camera = new THREE.PerspectiveCamera(45, 4 / 3, 1, 2000);
    rendu = new THREE.WebGLRenderer({ canvas: canevas3d, antialias: true });
    rendu.shadowMap.enabled = true;
    scene.environment = environnement();   // reflets des pieces metalliques (aluminium, ultrasons, jantes)
    scene.add(new THREE.HemisphereLight('#ffffff', '#6f757d', 1.3));
    const soleil = new THREE.DirectionalLight('#ffffff', 1.6);
    soleil.position.set(-80, 180, -60);
    soleil.castShadow = true;
    Object.assign(soleil.shadow.camera, { left: -130, right: 130, top: 110, bottom: -110, near: 10, far: 500 });
    soleil.shadow.mapSize.set(1024, 1024);
    scene.add(soleil);
    const contreJour = new THREE.DirectionalLight('#9cc7ff', 0.6);   // lisere bleute (rendu realiste)
    contreJour.position.set(140, 90, 120);
    scene.add(contreJour);
    texture = new THREE.CanvasTexture(S().fondSol());   // sol sans les tabliers des ponts
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    obstacles3d = new THREE.Group();
    scene.add(obstacles3d);
    creerRobot();
    manipulationCamera();
}

/** Sol : plaque de 200 x 150 cm, 1,25 cm par maille, soulevee selon le relief de la piste. */
/** Ciel en degrade (clair en haut, sol chaud en bas) filtre par PMREM : donne aux metaux quelque chose a refleter. */
function environnement() {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 32;
    const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, '#f4f7fb'); g.addColorStop(0.48, '#c9d3de'); g.addColorStop(0.52, '#8d8a84'); g.addColorStop(1, '#5d5b57');
    c.fillStyle = g; c.fillRect(0, 0, 64, 32);
    const t = new THREE.CanvasTexture(cv);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(rendu), env = pmrem.fromEquirectangular(t).texture;
    pmrem.dispose(); t.dispose();
    return env;
}

function construireSol() {
    if (solMesh) { scene.remove(solMesh); solMesh.geometry.dispose(); }
    const v = S(), geo = new THREE.PlaneGeometry(v.LARGEUR, v.HAUTEUR, 160, 120);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, v.hauteurFixe(pos.getX(i) + v.LARGEUR / 2, pos.getZ(i) + v.HAUTEUR / 2));
    geo.computeVertexNormals();
    // Sol creme legerement grise, sinon l'eclairage sature le fond et efface les gris clairs du relief et des joints.
    solMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texture, color: '#d8d5cf' }));
    solMesh.receiveShadow = true;
    scene.add(solMesh);
    // Bascules : planche texturee par sa dalle, sur un pied central. Elle penche le long de l'axe u de la dalle
    // (rot = quarts de tour) : selon x pour rot 0 et 2, selon y (Z de Three.js) pour rot 1 et 3.
    // Ponts : tablier a sa hauteur, texture vue de dessus, sur quatre piliers d'angle (le passage du milieu reste libre).
    for (const g of ponts3d) scene.remove(g);
    ponts3d = [];
    for (const pt of v.ponts()) {
        const D = v.DALLE, x0 = pt.c * D, y0 = pt.r * D, morceau = document.createElement('canvas');
        morceau.width = morceau.height = D * v.ECH;
        morceau.getContext('2d').drawImage(v.fondPont(), x0 * v.ECH, y0 * v.ECH, D * v.ECH, D * v.ECH, 0, 0, D * v.ECH, D * v.ECH);
        const tex = new THREE.CanvasTexture(morceau);
        tex.colorSpace = THREE.SRGBColorSpace;
        const bord = new THREE.MeshLambertMaterial({ color: '#c9ced4' });
        const tablier = new THREE.Mesh(new THREE.BoxGeometry(D, 0.6, D), [bord, bord, new THREE.MeshLambertMaterial({ map: tex }), bord, bord, bord]);
        tablier.position.y = pt.h - 0.3;
        tablier.castShadow = tablier.receiveShadow = true;
        const groupe = new THREE.Group();
        groupe.add(tablier);
        const matPilier = new THREE.MeshLambertMaterial({ color: '#8a9199' });
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const pilier = new THREE.Mesh(new THREE.BoxGeometry(1.2, pt.h - 0.6, 1.2), matPilier);
            pilier.position.set(dx * (D / 2 - 0.6), (pt.h - 0.6) / 2, dz * (D / 2 - 0.6));
            pilier.castShadow = true;
            groupe.add(pilier);
        }
        const [X, , Z] = versThree(x0 + D / 2, y0 + D / 2, 0);
        groupe.position.set(X, 0, Z);
        scene.add(groupe);
        ponts3d.push(groupe);
    }
    for (const g of bascules3d) scene.remove(g);
    bascules3d = [];
    for (const bs of v.bascules()) {
        const D = v.DALLE, x0 = bs.c * D, y0 = bs.r * D, morceau = document.createElement('canvas');
        morceau.width = morceau.height = D * v.ECH;
        morceau.getContext('2d').drawImage(v.fond, x0 * v.ECH, y0 * v.ECH, D * v.ECH, D * v.ECH, 0, 0, D * v.ECH, D * v.ECH);
        const tex = new THREE.CanvasTexture(morceau);
        tex.colorSpace = THREE.SRGBColorSpace;
        const bord = new THREE.MeshLambertMaterial({ color: '#d7dbe0' });
        const planche = new THREE.Mesh(new THREE.BoxGeometry(D, 0.6, D), [bord, bord, new THREE.MeshLambertMaterial({ map: tex }), bord, bord, bord]);
        planche.castShadow = planche.receiveShadow = true;
        planche.position.y = v.PIVOT_BASCULE;
        const pied = new THREE.Mesh(new THREE.BoxGeometry(bs.rot % 2 ? D * 0.9 : 1.2, v.PIVOT_BASCULE, bs.rot % 2 ? 1.2 : D * 0.9), new THREE.MeshLambertMaterial({ color: '#8a9199' }));
        pied.position.y = v.PIVOT_BASCULE / 2;
        const groupe = new THREE.Group();
        const [X, , Z] = versThree(x0 + D / 2, y0 + D / 2, 0);
        groupe.position.set(X, 0, Z);
        groupe.add(planche, pied);
        groupe.userData = { planche, cle: bs.c + ',' + bs.r, rot: bs.rot };
        scene.add(groupe);
        bascules3d.push(groupe);
    }
}

/** Roue a pneu crante et jante ; groupe qui tourne autour de son axe (z) avec la distance parcourue (lisser). */
function creerRoue(R, LW, couleurJante, cote) {
    const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0 }, o));
    const roue = new THREE.Group(), pneu = mat('#161616', { roughness: 0.95 });
    const p = new THREE.Mesh(new THREE.CylinderGeometry(R, R, LW, 40), pneu);
    p.rotation.x = Math.PI / 2; p.castShadow = true;
    const jante = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.6, R * 0.6, LW + 0.08, 32), mat(couleurJante, { metalness: 0.6, roughness: 0.35 }));
    jante.rotation.x = Math.PI / 2;
    const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.16, R * 0.16, LW + 0.16, 16), mat('#d5d9de', { metalness: 0.9, roughness: 0.25 }));
    moyeu.rotation.x = Math.PI / 2;
    roue.add(p, jante, moyeu);
    for (let k = 0; k < 24; k++) {   // crampons du pneu
        const a = k / 24 * Math.PI * 2, cran = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, LW * 0.86), pneu);
        cran.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
        cran.rotation.z = a;
        roue.add(cran);
    }
    roue.userData = { cote, r: R };
    return roue;
}

/** Face horizontale texturee par un rectangle de la photo vue de dessus (coins en px de la photo). */
function facePhoto(tex, [px0, py0, px1, py1], versXZ, y) {
    const v = S(), W = v.photo.naturalWidth, H = v.photo.naturalHeight, pos = [], uv = [];
    for (const [px, py] of [[px0, py0], [px1, py0], [px1, py1], [px0, py1]]) {
        const [X, Z] = versXZ(px, py);
        pos.push(X, y, Z); uv.push(px / W, 1 - py / H);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide, transparent: true, alphaTest: 0.3 }));
    m.receiveShadow = true;
    return m;
}

/** mBot1 realiste (maquette A, dec. 2026) construit sur la photo vue de dessus (mbot1.png, l'avant en haut) : la photo
    de la carte mCore dans son boitier transparent est plaquee sur le dessus du chassis en aluminium bleu ; capteur a
    ultrasons a l'avant (carte bleue, deux capteurs chromes), roues de 6,6 cm a crampons, roulette a bille sous l'avant,
    LED 1 et LED 2 de la carte qui brillent. Reperes de la photo : avant = haut de l'image (+X), droite de l'image =
    droite du robot (+Z) ; 27,1 px/cm, axe des roues en y = PHOTO.axeY, milieu en x = PHOTO.centreX. */
function creerRobot() {
    const v = S(), k = v.PHOTO.pxParCm;
    const versXZ = (px, py) => [(v.PHOTO.axeY - py) / k, (px - v.PHOTO.centreX) / k];
    const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0 }, o));
    const ombre = m => { m.castShadow = true; return m; };
    robot3d = new THREE.Group();
    robot3d.rotation.order = 'YZX';
    // 1. Chassis en aluminium anodise bleu, sous le dessus photographie (px 58 a 295, py 48 a 378)
    const [xAv, zG] = versXZ(58, 48), [xAr, zD] = versXZ(295, 378), HAUT = 6.2;
    const chassis = ombre(new THREE.Mesh(new THREE.BoxGeometry(xAv - xAr, HAUT - 1.2, zD - zG), mat('#2f8fd0', { metalness: 0.55, roughness: 0.38 })));
    chassis.position.set((xAv + xAr) / 2, (HAUT + 1.2) / 2, (zG + zD) / 2);
    robot3d.add(chassis);
    const poserPhoto = () => {
        const tex = new THREE.Texture(v.photo);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.needsUpdate = true;
        robot3d.add(facePhoto(tex, [58, 48, 295, 378], versXZ, HAUT + 0.03));
    };
    if (v.photo.complete && v.photo.naturalWidth) poserPhoto(); else v.photo.addEventListener('load', poserPhoto, { once: true });
    // 2. Capteur a ultrasons : carte bleue debout a l'avant du chassis, deux capteurs chromes tournes vers l'avant
    const carteUS = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 4.6), mat('#1f5fa8', { roughness: 0.5 })));
    carteUS.position.set(xAv + 0.15, 3.6, 0);
    robot3d.add(carteUS);
    for (const px of [135, 215]) {
        const z = versXZ(px, 0)[1];
        const oeil = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.3, 32, 1, true), mat('#d5d9de', { metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide })));
        oeil.rotation.z = Math.PI / 2; oeil.position.set(xAv + 0.9, 3.6, z);
        const grille = new THREE.Mesh(new THREE.CircleGeometry(0.75, 32), mat('#2c3036', { roughness: 0.9 }));
        grille.rotation.y = Math.PI / 2; grille.position.set(xAv + 1.5, 3.6, z);
        robot3d.add(oeil, grille);
    }
    // 3. Roues : de part et d'autre du chassis, sur l'axe mesure (ENTRAXE)
    roues = [];
    for (const cote of [-1, 1]) {
        const roue = creerRoue(v.ROUE_D / 2, 1.85, '#c9ced4', cote);
        roue.position.set(0, v.ROUE_D / 2, cote * v.ENTRAXE / 2);
        robot3d.add(roue);
        roues.push(roue);
    }
    // 4. Roulette a bille sous l'avant
    const support = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.3, 20), mat('#2a2e33'));
    support.position.set(6.4, 1.1, 0);
    const bille = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), mat('#d5d9de', { metalness: 0.9, roughness: 0.2 }));
    bille.position.set(6.4, 0.5, 0);
    robot3d.add(support, bille);
    // 5. LED 1 et LED 2 de la carte mCore, aux positions de la vue de dessus (LEDS_PHOTO), lumineuses une fois allumees
    ledsMesh = [];
    for (const [px, py] of v.LEDS_PHOTO) {
        const [X, Z] = versXZ(px, py);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#3a4048', { roughness: 0.25 }));
        led.position.set(X, HAUT + 0.08, Z);
        robot3d.add(led);
        ledsMesh.push(led);
    }
    robot3d.userData.voie = v.ENTRAXE;
    scene.add(robot3d);
}

/** Lissage : le robot dessine rejoint la position calculee en ~0,1 s ; un saut (robot replace, deplace a la souris)
    est suivi d'un coup. Les roues tournent de la distance parcourue par chacune. */
function lisser(cible, dt) {
    const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
    const saut = !affiche || Math.hypot(cible.x - affiche.x, cible.z - affiche.z) > 15 || cible.tombe !== affiche.tombe;
    const x0 = affiche ? affiche.x : cible.x, z0 = affiche ? affiche.z : cible.z, c0 = affiche ? affiche.cap : cible.cap;
    if (saut || moinsAnimer()) affiche = Object.assign({}, cible);
    else {
        const k = 1 - Math.exp(-dt / 0.09), kc = 1 - Math.exp(-dt / 0.14);
        affiche.x += (cible.x - affiche.x) * k;
        affiche.y += (cible.y - affiche.y) * k;
        affiche.z += (cible.z - affiche.z) * k;
        affiche.cap = c0 + angle(cible.cap - c0) * kc;
        affiche.tangage += (cible.tangage - affiche.tangage) * k;
        affiche.echelle = cible.echelle;
        affiche.tombe = cible.tombe;
    }
    if (saut) return;
    // Distance parcourue vers l'avant (signe) et rotation : roue gauche / droite (cm), puis angle de chaque roue.
    const avance = (affiche.x - x0) * Math.cos(c0) - (affiche.z - z0) * Math.sin(c0);   // avant local = (cos, 0, -sin)
    const dCap = angle(affiche.cap - c0), voie = robot3d.userData.voie || 11;
    for (const roue of roues) roue.rotation.z -= (avance + roue.userData.cote * dCap * voie / 2) / (roue.userData.r * (affiche.echelle || 1));
}

function majScene() {
    const v = S();
    if (v.piste() !== pisteVue || v.version() !== versionVue) {
        texture.image = v.fondSol();
        texture.needsUpdate = true;
        construireSol();   // relief et bascules : la piste a pu changer (choix de piste ou dalles modifiees)
        pisteVue = v.piste(); versionVue = v.version();
    }
    // obstacles : boites de carton de 15 cm de haut
    const obs = v.obstacles();
    if (obs.length !== nbObstacles) {
        obstacles3d.clear();
        for (const o of obs) {
            const boite = new THREE.Mesh(new THREE.BoxGeometry(o.w, 15, o.h), new THREE.MeshLambertMaterial({ color: '#b07a46' }));
            boite.castShadow = boite.receiveShadow = true;
            obstacles3d.add(boite);
        }
        nbObstacles = obs.length;
    }
    obs.forEach((o, i) => { const [X, , Z] = versThree(o.x + o.w / 2, o.y + o.h / 2, 0); obstacles3d.children[i].position.set(X, 7.5, Z); });
    // robot, dessine lisse
    const maintenant = performance.now(), dt = Math.min(0.1, (maintenant - (dernierInstant || maintenant)) / 1000);
    dernierInstant = maintenant;
    const r = v.robot(), [X, Y, Z] = versThree(r.x, r.y, r.z);
    lisser({ x: X, y: Y, z: Z, cap: -r.a, tangage: r.tangage, echelle: v.echelle(), tombe: !!r.tombe }, dt);
    robot3d.position.set(affiche.x, affiche.y, affiche.z);
    robot3d.rotation.y = affiche.cap;
    robot3d.rotation.z = affiche.tangage;
    robot3d.rotation.x = affiche.tombe ? 0.5 : 0;   // tombe : couche sur le cote
    robot3d.scale.setScalar(affiche.echelle);
    v.leds().forEach(([rr, g, b], i) => {
        const m = ledsMesh[i].material;
        if (rr || g || b) { m.color.setRGB(rr / 255, g / 255, b / 255); m.emissive.setRGB(rr / 255, g / 255, b / 255); m.emissiveIntensity = 1.6; }
        else { m.color.set('#3a4048'); m.emissive.setRGB(0, 0, 0); }
    });
    // bascules : pente t * PIVOT / (D / 2) le long de l'axe u de la dalle
    const etats = Object.fromEntries(v.bascules().map(bs => [bs.c + ',' + bs.r, bs.t]));
    for (const g of bascules3d) {
        const { planche, cle, rot } = g.userData, angle = Math.atan((etats[cle] ?? 1) * v.PIVOT_BASCULE / (v.DALLE / 2));
        planche.rotation.set(0, 0, 0);
        if (rot === 0) planche.rotation.z = angle; else if (rot === 2) planche.rotation.z = -angle;
        else if (rot === 1) planche.rotation.x = -angle; else planche.rotation.x = angle;
    }
    // camera en orbite autour du centre de la piste
    const d = cam.distance;
    camera.position.set(d * Math.cos(cam.site) * Math.sin(cam.lacet), d * Math.sin(cam.site), d * Math.cos(cam.site) * Math.cos(cam.lacet));
    camera.lookAt(0, 0, 0);
}

function dimensionner() {
    const l = Math.max(100, canevas3d.clientWidth), h = Math.round(l * 0.75);
    if (canevas3d.width !== l || canevas3d.height !== h) {
        rendu.setSize(l, h, false);
        camera.aspect = l / h;
        camera.updateProjectionMatrix();
    }
}

function boucle() {
    if (!actif) return;
    dimensionner();
    majScene();
    rendu.render(scene, camera);
    requestAnimationFrame(boucle);
}

function manipulationCamera() {
    let prise = null;
    canevas3d.addEventListener('pointerdown', e => { prise = { x: e.clientX, y: e.clientY }; canevas3d.setPointerCapture(e.pointerId); canevas3d.classList.add('glisse'); });
    canevas3d.addEventListener('pointermove', e => {
        if (!prise) return;
        cam.lacet -= (e.clientX - prise.x) * 0.008;
        cam.site = Math.max(0.15, Math.min(1.5, cam.site + (e.clientY - prise.y) * 0.006));
        prise = { x: e.clientX, y: e.clientY };
    });
    const lacher = () => { prise = null; canevas3d.classList.remove('glisse'); };
    canevas3d.addEventListener('pointerup', lacher);
    canevas3d.addEventListener('pointercancel', lacher);
    canevas3d.addEventListener('wheel', e => { e.preventDefault(); cam.distance = Math.max(60, Math.min(450, cam.distance * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
    // Clavier : fleches pour tourner, + et - pour zoomer (la vue reste utilisable sans souris).
    canevas3d.tabIndex = 0;
    canevas3d.addEventListener('keydown', e => {
        const k = { ArrowLeft: () => { cam.lacet += 0.1; }, ArrowRight: () => { cam.lacet -= 0.1; },
                    ArrowUp: () => { cam.site = Math.min(1.5, cam.site + 0.08); }, ArrowDown: () => { cam.site = Math.max(0.15, cam.site - 0.08); },
                    '+': () => { cam.distance = Math.max(60, cam.distance * 0.9); }, '-': () => { cam.distance = Math.min(450, cam.distance * 1.1); } }[e.key];
        if (k) { k(); e.preventDefault(); }
    });
}

bouton.addEventListener('click', async () => {
    actif = !actif;
    bouton.textContent = actif ? 'Vue de dessus' : 'Vue 3D';
    bouton.classList.toggle('actif', actif);
    if (aide) aide.textContent = actif ? AIDE_3D : AIDE_PLAT;
    if (actif && !THREE) {
        bouton.disabled = true;
        try { await initialiser(); }
        catch (e) {
            actif = false; bouton.textContent = 'Vue 3D';
            if (window.consoleAjouterLigne) window.consoleAjouterLigne('Vue 3D indisponible sur cet ordinateur : ' + (e && e.message ? e.message : e), 'err');
            if (aide) aide.textContent = AIDE_PLAT;
            return;
        } finally { bouton.disabled = false; }
    }
    plat.hidden = actif;
    canevas3d.hidden = !actif;
    if (actif) { affiche = null; dernierInstant = 0; requestAnimationFrame(boucle); }
});

window.vue3dTest = { cam, etat: () => ({ actif, charge: !!THREE }), affiche: () => (affiche ? Object.assign({}, affiche) : null) };
