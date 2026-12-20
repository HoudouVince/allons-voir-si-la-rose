/* =====================================================================
   CONFIGURATION — Allons voir si la rose… (PWA fleuriste, Rennes)
   Même rôle que activite.js dans les applis N'EPS : nom, couleurs, version,
   valeurs par défaut des Paramètres (modifiables ensuite dans l'appli).
   ===================================================================== */
window.APP_CONFIG = {
  id: 'fleuriste-rennes-k7p2',      // NE JAMAIS CHANGER après diffusion (clé de stockage)
  name: 'Allons voir si la rose…',
  short: 'La Rose',
  sub: 'Commandes · tournées de livraison · Rennes',
  author: 'Vincent HOUDOU',
  color: '#1C4844',                 // vert canard de la devanture
  accent: '#C4623A',                // terracotta de la façade
  version: '1.5.0',

  /* Boutique : coordonnées par défaut = centre de Rennes (à régler dans ⚙️ Paramètres) */
  /* Coordonnées approchées : relocalisées automatiquement au premier lancement avec connexion */
  shop: { nom: 'Allons voir si la rose…', adresse: '81 rue de Vern, 35200 Rennes', lat: 48.0930, lng: -1.6620, approx: true,
          tel: '02 23 30 13 90', ouverture: '09:00', fermeture: '19:00' },

  /* Véhicules : capacité en « emplacements » (1 bouquet = 1 emplacement, voir l'encombrement des produits).
     equipe : 2 = livraison en binôme (deux vélos : l'un surveille pendant que l'autre livre). Capacité = total du binôme. */
  vehicles: [
    { id: 'v1', nom: 'Binôme vélos', mode: 'velo', cap: 8, equipe: 2, vitesse: 15, rayon: 5, critere: 'sur', actif: true },
    { id: 'c1', nom: 'Voiture', mode: 'voiture', cap: 20, equipe: 2, vitesse: 28, rayon: 15, critere: 'rapide', actif: true },
  ],

  /* Catalogue : encombrement = nombre d'emplacements occupés dans le vélo / la voiture ; s = saisons (vide = toute l'année) */
  products: [
    { id: 'bq', nom: 'Bouquet rond', ico: '💐', place: 1, prix: 40 },
    { id: 'ch', nom: 'Bouquet champêtre', ico: '🌾', place: 1, prix: 40 },
    { id: 'ct', nom: 'Centre de table', ico: '🕯️', place: 2, prix: 45 },
    { id: 'cp', nom: 'Composition', ico: '🌸', place: 2, prix: 50 },
    { id: 'pl', nom: 'Plante', ico: '🪴', place: 2, prix: 35 },
    { id: 'dl', nom: 'Deuil (gerbe, couronne)', ico: '🕊️', place: 4, prix: 90 },
    { id: 'rs', nom: 'Rose(s) à l\'unité', ico: '🌹', place: 1, prix: 6 },
    { id: 'av', nom: 'Couronne de l\'Avent', ico: '🎄', place: 2, prix: 45, s: ['hiver'] },
    { id: 'ms', nom: 'Brin de muguet', ico: '🔔', place: 1, prix: 8, s: ['printemps'] },
  ],

  /* Choix rapides du formulaire (modifiables ici) */
  couleurs: ['Rouge', 'Rose', 'Blanc', 'Jaune', 'Orange', 'Violet', 'Bleu', 'Pastel', 'Vif', 'Blanc et vert', 'Libre choix'],
  /* Fleurs et feuillages, avec leurs saisons (P = printemps, E = été, A = automne, H = hiver). Réglables dans ⚙️ → 🌸 Saisons. */
  flora: [
    ...[['Roses', 'PEAH'], ['Lys', 'PEAH'], ['Orchidée', 'PEAH'], ['Gerbera', 'PEAH'], ['Œillets', 'PEAH'], ['Alstroemère', 'PEAH'], ['Fleurs séchées', 'PEAH'],
      ['Tulipes', 'HP'], ['Renoncules', 'HP'], ['Anémones', 'HP'], ['Jacinthes', 'HP'], ['Mimosa', 'H'], ['Amaryllis', 'H'], ['Hellébores', 'H'],
      ['Pivoines', 'P'], ['Muguet', 'P'], ['Lilas', 'P'], ['Iris', 'P'], ['Pois de senteur', 'PE'],
      ['Tournesols', 'E'], ['Zinnias', 'E'], ['Lisianthus', 'E'], ['Delphinium', 'E'], ['Dahlias', 'EA'], ['Cosmos', 'EA'], ['Hortensia', 'EA'],
      ['Chrysanthèmes', 'A'], ['Asters', 'A'], ['Célosies', 'A']].map(([n, s]) => ({ n, t: 'fleur', s: [...s].map(c => ({ P: 'printemps', E: 'ete', A: 'automne', H: 'hiver' })[c]) })),
    ...[['Eucalyptus', 'PEAH'], ['Pittosporum', 'PEAH'], ['Ruscus', 'PEAH'], ['Fougère', 'PEAH'], ['Lierre', 'PEAH'], ['Olivier', 'PEAH'], ['Asparagus', 'PEAH'],
      ['Branches de saule', 'P'], ['Graminées', 'EA'], ['Feuillage d\'automne', 'A'], ['Houx', 'H'], ['Branches de sapin', 'H'], ['Skimmia', 'H']].map(([n, s]) => ({ n, t: 'feuillage', s: [...s].map(c => ({ P: 'printemps', E: 'ete', A: 'automne', H: 'hiver' })[c]) })),
  ],
  budgets: [30, 40, 50, 60, 80, 100],

  /* Créneaux de livraison proposés à la prise de commande */
  slots: [
    { n: 'Matin', h1: '09:00', h2: '12:00' },
    { n: 'Midi', h1: '12:00', h2: '14:00' },
    { n: 'Après-midi', h1: '14:00', h2: '17:00' },
    { n: 'Fin de journée', h1: '17:00', h2: '19:00' },
  ],

  stopMin: 5,          // temps passé à chaque livraison (minutes)
  detour: 1.35,        // facteur « vol d'oiseau → route » quand le calcul d'itinéraire en ligne est impossible
  pin: '1234',         // code des Paramètres

  /* Services en ligne (gratuits, sans clé). Hors connexion, l'appli calcule à vol d'oiseau. */
  geocoder: 'https://data.geopf.fr/geocodage/search',         // Base Adresse Nationale (IGN Géoplateforme)
  router: 'https://valhalla1.openstreetmap.de',                // Valhalla (OpenStreetMap, serveur FOSSGIS)
  tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
};
