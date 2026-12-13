// vue3d.js — vue en 3D de la piste et du robot (Three.js 0.160.0, embarque dans lib/three, licence MIT).
//
// La simulation reste celle de simulateur.js (memes calculs, meme horloge) : cette vue ne fait que la montrer en relief.
// Le sol est le dessin de la piste (texture), souleve aux etages et aux rampes (hauteurFixe) ; la bascule est une planche
// qui pivote ; le robot est un petit chassis surmonte de la photo vue de dessus, avec ses roues et ses LED.
// Repris de l'editeur mBot2 (dec. 2026) : robot adapte au mBot1 (photo l'avant en haut, 2 LED de la carte mCore).
// Reperes : simulateur en cm (x vers la droite, y vers le bas, z vers le haut) -> Three.js (x, y vers le haut, z) :
// X = x - 100, Y = z, Z = y - 75. Three.js n'est charge qu'au premier clic sur « Vue 3D ».

const $ = id => document.getElementById(id);
const bouton = $('btn-vue3d'), canevas3d = $('piste3d'), plat = $('piste'), aide = document.querySelector('.aide-piste');
const AIDE_PLAT = aide ? aide.textContent : '';
const AIDE_3D = 'Vue 3D : glissez pour tourner autour de la piste, molette pour zoomer. Pour déplacer le robot ou un obstacle, revenez à la vue de dessus.';

let THREE = null, scene, camera, rendu, solMesh, texture, robot3d, ledsMesh = [], bascules3d = [], ponts3d = [], obstacles3d;
let actif = false, versionVue = -1, pisteVue = null, nbObstacles = -1;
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
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f96', 1.6));
    const soleil = new THREE.DirectionalLight('#ffffff', 1.6);
    soleil.position.set(-80, 180, -60);
    soleil.castShadow = true;
    Object.assign(soleil.shadow.camera, { left: -130, right: 130, top: 110, bottom: -110, near: 10, far: 500 });
    soleil.shadow.mapSize.set(1024, 1024);
    scene.add(soleil);
    texture = new THREE.CanvasTexture(S().fondSol());   // sol sans les tabliers des ponts
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    obstacles3d = new THREE.Group();
    scene.add(obstacles3d);
    creerRobot();
    manipulationCamera();
}

/** Sol : plaque de 200 x 150 cm, 1,25 cm par maille, soulevee selon le relief de la piste. */
function construireSol() {
    if (solMesh) { scene.remove(solMesh); solMesh.geometry.dispose(); }
    const v = S(), geo = new THREE.PlaneGeometry(v.LARGEUR, v.HAUTEUR, 160, 120);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, v.hauteurFixe(pos.getX(i) + v.LARGEUR / 2, pos.getZ(i) + v.HAUTEUR / 2));
    geo.computeVertexNormals();
    solMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texture }));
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

/** Robot : chassis sombre, deux roues, photo vue de dessus posee au-dessus, 2 LED de la carte mCore. */
function creerRobot() {
    const v = S(), C = v.CORPS;
    robot3d = new THREE.Group();
    robot3d.rotation.order = 'YZX';
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(C.avant - C.arriere - 1, 5, 2 * C.demiLargeur - 3.4), new THREE.MeshLambertMaterial({ color: '#2f6fb0' }));
    chassis.position.set((C.avant + C.arriere) / 2 - 0.5, 3.5, 0);
    chassis.castShadow = true;
    robot3d.add(chassis);
    const matRoue = new THREE.MeshLambertMaterial({ color: '#141414' });
    for (const cote of [-1, 1]) {
        const roue = new THREE.Mesh(new THREE.CylinderGeometry(v.ROUE_D / 2, v.ROUE_D / 2, 1.7, 24), matRoue);
        roue.rotation.x = Math.PI / 2;
        roue.position.set(0, v.ROUE_D / 2, cote * v.ENTRAXE / 2);
        roue.castShadow = true;
        robot3d.add(roue);
    }
    // Photo du mBot1 (mbot1.png, l'avant en haut) : meme placement que la vue de dessus (axe des roues en y = PHOTO.axeY,
    // milieu en x = PHOTO.centreX). Le haut de l'image va vers l'avant (+X), sa droite vers la droite du robot (+Z).
    const poserPhoto = () => {
        const s = v.PHOTO.pxParCm, W = v.photo.naturalWidth, H = v.photo.naturalHeight;
        const tex = new THREE.Texture(v.photo);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        const geo = new THREE.PlaneGeometry(W / s, H / s);
        geo.rotateX(-Math.PI / 2);   // haut de l'image vers -Z
        geo.rotateY(-Math.PI / 2);   // puis vers +X (avant du robot)
        geo.translate(-(H / 2 - v.PHOTO.axeY) / s, 0, (W / 2 - v.PHOTO.centreX) / s);
        const dessus = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.3 }));
        dessus.position.y = 6.4;
        dessus.castShadow = true;
        robot3d.add(dessus);
    };
    if (v.photo.complete && v.photo.naturalWidth) poserPhoto(); else v.photo.addEventListener('load', poserPhoto, { once: true });
    // LED 1 et LED 2, aux positions de la vue de dessus (LEDS_PHOTO, en pixels de la photo)
    for (const [px, py] of v.LEDS_PHOTO) {
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: '#000' }));
        led.position.set((v.PHOTO.axeY - py) / v.PHOTO.pxParCm, 6.9, (px - v.PHOTO.centreX) / v.PHOTO.pxParCm);
        robot3d.add(led);
        ledsMesh.push(led);
    }
    scene.add(robot3d);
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
    // robot
    const r = v.robot(), [X, Y, Z] = versThree(r.x, r.y, r.z);
    robot3d.position.set(X, Y, Z);
    robot3d.rotation.y = -r.a;
    robot3d.rotation.z = r.tangage;
    robot3d.rotation.x = r.tombe ? 0.5 : 0;   // tombe : couche sur le cote
    robot3d.scale.setScalar(v.echelle());
    v.leds().forEach(([rr, g, b], i) => {
        const allumee = rr || g || b;
        ledsMesh[i].material.color.setRGB(allumee ? rr / 255 : 0.2, allumee ? g / 255 : 0.22, allumee ? b / 255 : 0.25);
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
    if (actif) requestAnimationFrame(boucle);
});

window.vue3dTest = { cam, etat: () => ({ actif, charge: !!THREE }) };
