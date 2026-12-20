// Profil du projet : ce qui distingue cet editeur des autres EasyBloc (lu par les fichiers du socle,
// voir EasyBloc_socle/LISEZMOI.md). Sans profil, un fichier du socle prend les valeurs de la micro:bit.
window.PROFIL_EASYBLOC = {
    produit: 'EasyBloc mBot1',
    robot: 'mBot1',
    extensionProgramme: '.ino',          // programmes enregistres (panneau IA)
    ia: {                              // panneau IA (ia.js)
        connecte: 'Robot connecté : les résultats lui sont envoyés.',
        deconnecte: 'Aucun robot connecté : envoyez le programme ou cliquez sur « Écouter le robot » dans la console.',
        envoyer: 'Envoyer au robot',
        envoiEnCours: 'Envoi au robot en cours',
    },
};
