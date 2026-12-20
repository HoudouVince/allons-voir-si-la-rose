# Allons voir si la rose… · PWA commandes et tournées (Rennes)

**Conception : Vincent HOUDOU** · v1.2.0

Une appli web installable (PWA) pour la fleuriste « Allons voir si la rose… », 81 rue de Vern, 35200 Rennes. Elle sert à prendre les commandes, à suivre la préparation et à organiser les tournées de livraison à **vélo (jusqu'à 5 km)** ou en **voiture (jusqu'à 15 km)**.
Elle reprend la forme et l'architecture des applis N'EPS : thème `styles.css` inchangé, accueil en 3 grandes tuiles, code d'accès aux paramètres, données gardées sur l'appareil, échanges par QR codes, sans serveur.
Elle marche sur tablette, téléphone et ordinateur, **avec ou sans connexion**.

## Mise en ligne
1. Publier ce dossier sur **GitHub Pages** ou **La Forge** (le fichier `.gitlab-ci.yml` est fourni). Le **https** est obligatoire pour la caméra, l'installation et les QR codes.
2. **Installer avec un QR code** : Accueil → 📲 Installer l'appli → QR d'installation, « Envoyer le lien » ou **Affiche A4** à imprimer pour la boutique.
   Sur iPhone ou iPad : Safari → Partager → « Sur l'écran d'accueil ». Sur Android : Chrome → ⋮ → « Installer l'application ».
3. Sur chaque nouvel appareil : ⚙️ Paramètres → 💾 Données & QR → scanner le **QR de configuration** (boutique, véhicules, produits, créneaux, équipe).
4. **Mise à jour** : augmenter `version` dans `config.js` et `CACHE` dans `sw.js`.
5. Code des paramètres par défaut : **1234** (à changer dans ⚙️ → 💾 Données).

## Nouveautés 1.6 : qui part avec la tournée ?

Une fois la tournée validée, deux choix sur sa fiche (🧭 Livraison → la tournée) :
- **📱 Livrer avec cet appareil (sans QR)** : l'employé la prend sur son téléphone synchronisé ; elle s'ouvre directement (carte, ordre, n° de bouquets, Waze/Maps).
- **📲 Livrer avec un autre appareil (QR à flasher)** : pour un livreur extérieur ou un téléphone non synchronisé.
La fiche note qui l'a prise, sur quel appareil et à quelle heure ; on peut la reprendre au dernier moment sur un autre téléphone. Les équipiers prévus la voient déjà sur leur accueil (« Ma tournée ») tant que personne ne l'a prise ; le premier qui part (« 🚀 On part ! » ou premier « Livré ») la prend. En binôme, ce que l'un marque « Livré » s'affiche aussi chez l'autre.
Sécurité de la synchro : un appareil qui rejoint le groupe relève d'abord tout, pour ne pas écraser les réglages des autres.

## Nouveautés 1.5 : synchronisation automatique chiffrée

⚙️ → 🔄 Synchro. Les commandes, leur état, les tournées, les cartes fidélité, les abonnements, les comptes pros, les factures et les réglages passent d'un appareil à l'autre en quelques secondes (toutes les 5 s quand l'appli est ouverte).
- **Chiffrement sur l'appareil** (AES-GCM 256, clé tirée du « code du magasin » par PBKDF2) : le relais ne stocke que des données illisibles ; le code ne part jamais sur internet, il passe par le QR de configuration.
- **Relais** : une base Supabase gratuite, région Paris. Pas d'accès direct à la table : seulement deux fonctions (déposer / relever) qui exigent le n° de groupe tiré du code.
- **Hors connexion** : les changements attendent et partent au retour du réseau. Chaque appareil garde toutes ses données (sauvegardes et points de restauration inchangés).
- **Livreur** : si son téléphone est synchronisé, « Livré » / « Absent » apparaît tout de suite dans le suivi de la boutique.
- **Plusieurs onglets** sur un même ordinateur : mise à jour instantanée.
- Identifiant propre à chaque appareil (3 caractères) dans les n° de commande, de tournée et de facture : pas de doublon entre appareils.
- Pastille en bas de l'écran : 🟢 synchro à jour, 🟠 hors ligne / en attente, 🔴 erreur.
- Mise en place : voir l'onglet 🔄 Synchro (compte gratuit, script SQL à coller une fois, adresse + clé publique, code du magasin).

## Nouveautés 1.4 : facturation

Bouton **6 · Facturation** sur l'accueil (mentions du magasin : ⚙️ → 🧾 Facturation ; taux de TVA par produit : ⚙️ → 💐 Produits).
- **Facture immédiate** depuis une commande (« Faire la facture maintenant ») : impression, PDF, envoi par e-mail (partage du PDF sur téléphone, ou PDF + message prérempli sur ordinateur).
- **Fin de mois** : chaque commande peut être rattachée à un **compte pro** (« Facturer à ») ; 🧾 → À facturer → une facture récapitulative par compte, une ligne par commande.
- **Conforme à la réforme** : numérotation continue (une série par appareil, ex. F2026H-0001), facture non modifiable (annulation par **avoir**), nouvelles mentions 2026 (SIREN du client, catégorie « Livraison de biens », adresse de livraison, option TVA sur les débits), pénalités et indemnité de 40 € pour les pros.
- **Chorus Pro** (mairies, hôpitaux, écoles) : n° d'engagement, code service, SIRET destinataire sur la facture ; PDF avec XML intégré et fichier XML CII (norme EN 16931) à déposer sur portail.chorus-pro.gouv.fr (cadre A1, ou A2 si déjà payée).
- **Plateforme agréée** (obligatoire pour émettre à partir du 1er septembre 2027 pour les TPE) : le fichier XML s'importe dans la plateforme choisie. 📊 Synthèse du mois : ventes HT/TVA/TTC par taux, particuliers et pros (e-reporting), export CSV pour le comptable.
- Test : ⚙️ → Données → « 🚲 8 commandes de test à vélo (Rennes) ».

## Nouveautés 1.3

**Accueil** : 1 Commandes · 2 Commandes à distance · 3 Livraison · 4 Carte fidélité · 5 Abonnements, et un petit bouton ⚙️ Paramètres à part. Le bandeau du jour ouvre le **tableau de suivi**.

**Suivi des commandes** (📋) : une colonne par état, avec un code couleur : Reçue (rouge), En confection (orange), Prête (vert), En livraison (bleu), Livrée (gris), À repasser (violet). Chaque étape note qui l'a faite (« Je suis… » sur l'accueil).

**Données protégées (RGPD)** : tout reste sur les appareils, rien sur internet.
- Double enregistrement (mémoire du navigateur + base IndexedDB), stockage « persistant » demandé au navigateur.
- Points de restauration automatiques toutes les 30 min (60 gardés) : ⚙️ → 🛡️ Données.
- Sauvegarde **chiffrée** (fichier `.rose`, AES-256, mot de passe) à copier sur clé USB ; rappel sur l'accueil après 12 h sans sauvegarde.
- Journal : qui a fait quoi, quand.
- Papier de secours : bon de commande avec QR (impression automatique possible), liste du jour.
- Installer l'appli sur l'écran d'accueil : sur iPhone, Safari peut effacer les données d'un site non installé après 7 jours sans visite.

**Commandes à distance** : Florajet, Rapid'Flore, Interflora, Aquarelle, site web. Saisie avec la source, le n° de commande et la photo (ou le PDF) du bon, gardée sur l'appareil.

**Carte fidélité** : 1 tampon par tranche de X € payés, récompense au bout de N tampons (réglable). Création seulement avec l'accord du client ; droit d'accès (export) et d'effacement. Carte imprimable avec QR.

**Abonnements** : chaque semaine, toutes les 2 semaines ou chaque mois ; les commandes sont créées 14 jours à l'avance et entrent dans la confection, les tournées et le suivi.

**Synchronisation** : par QR codes (sans frais). Une synchro chiffrée par internet pourra être testée plus tard.

## Nouveautés 1.2
- **Logo** tiré de l'illustration du magasin : l'enseigne « Allons voir si la rose… », les trois personnages et les plantes.
- « Places » devient **« emplacements »** partout.
- **Livraison en binôme** : chaque véhicule se règle « seul » ou « en binôme » (deux vélos : l'un surveille pendant que l'autre livre ; en voiture, l'un reste au véhicule). Dans la tournée, on choisit les deux livreurs, et le contrôle signale un binôme incomplet. La capacité d'un binôme de vélos est celle des deux vélos réunis.
- **Saisons** (⚙️ → 🌸 Saisons) : liste des fleurs et feuillages avec leurs saisons et leur disponibilité. La saison est automatique (selon la date de livraison) ou forcée. Dans 💐 Produits, chaque type de bouquet a aussi ses saisons (exemples : couronne de l'Avent en hiver, muguet au printemps) et peut être masqué. Le formulaire ne propose que ce qui est de saison, avec un bouton « Voir aussi hors saison ».
- **Personnel** : rôles confection, vente, encaissement et livraison, plusieurs possibles par personne. Seules les personnes « Livraison » sont proposées pour les tournées.

## Nouveautés 1.1
- **Logo et couleurs** du magasin : le lettrage crème « Allons voir si la rose… » sur le vert canard de la devanture, l'équipe et les fleurs.
- **Formulaire de commande** : prénom et nom, adresse, bâtiment, étage, digicode et téléphone du destinataire ; date et horaire souhaité ; type de bouquet (rond, champêtre, centre de table, composition, plante, deuil, roses) ; couleurs ; type de fleurs ; budget ; message ; prénom, nom et téléphone de l'expéditeur ; magasin.
- **Validation de la tournée** : un contrôle de cohérence (charge, adresses localisées, créneaux, bouquets prêts, téléphones, livreur) s'affiche. « ✅ Valider la tournée » débloque le QR du livreur. Toute modification de la tournée annule la validation.
- **Waze** : sur le téléphone du livreur, un grand bouton « 🚗 Waze → n° X » mène au prochain arrêt, et chaque arrêt a son bouton Waze. Les coordonnées viennent de la prise de commande : rien à retaper. Le livreur choisit son GPS (Waze, Google Maps ou Plans) et peut faire ouvrir le GPS vers l'arrêt suivant dès qu'il touche « Livré ». La boutique peut aussi afficher ou imprimer un **QR Waze par arrêt** (dans la feuille de route), à flasher pour lancer Waze directement.
  Waze ne sait pas enchaîner plusieurs adresses d'un coup : la tournée se fait donc arrêt par arrêt, dans l'ordre calculé.

## Les 3 volets
### 1 · Prise de commande
- Date, créneau (matin, midi, après-midi, fin de journée, ou heure précise), livraison ou retrait en boutique.
- Destinataire : nom, téléphone, adresse **localisée automatiquement** (Base Adresse Nationale), étage, digicode et consignes. La distance s'affiche avec 🚲 (zone vélo), 🚗 (zone voiture) ou ⚠️ hors zone.
- Articles choisis dans le catalogue (avec le nombre de places qu'ils occupent), description, message de la carte, prix, paiement, client qui commande, vendeur.
- **Préparation** : sur chaque commande, un bouton fait passer « À préparer » → « En préparation » → « Prête ». La fiche de préparation s'imprime.
- 📲 **Envoyer les commandes** : les commandes et tournées du jour passent sur l'appareil des préparateurs ou d'un collègue par QR (ou lien). La fusion garde la version la plus récente.

### 2 · Tournées
- 🧭 **Créer les tournées** : l'appli répartit les commandes du jour entre les véhicules disponibles. Elle respecte :
  - le **rayon** de chaque véhicule (5 km vélo, 15 km voiture, réglables) ;
  - la **capacité** (en places : un bouquet prend 1 place, une composition 2, un deuil 4… réglable) ;
  - les **créneaux** des destinataires, avec le temps passé à chaque livraison ;
  - les **retours à la boutique** pour recharger (un véhicule peut faire plusieurs tournées).
  Le vélo est choisi d'abord quand il peut livrer. L'ordre des arrêts est ensuite optimisé.
- **Itinéraire selon le mode** : vélo « 🛡️ le plus sûr » (pistes cyclables et rues calmes), « ⚡ rapide » ou « 📏 court » ; voiture « rapide », « court » ou « sûr » (évite rocade et voies rapides). Le réglage se fait par véhicule.
- Une tournée se modifie à la main : ⬆⬇ pour l'ordre, déplacer vers une autre tournée, retirer, ajouter, 🔄 réordonner. Les horaires sont recalculés.
- 🗺️ **Carte** de la tournée : boutique, arrêts numérotés, tracé, cercle de la zone.
- 🏷️ **Étiquettes** à coller sur les bouquets, par exemple **V1·3** pour le 3e arrêt de la tournée vélo n° 1. Conseil de chargement : le dernier arrêt au fond.
- 🖨️ **Feuille de route** (A4) : carte, n° de bouquet, heure prévue, destinataire, adresse, **téléphone**, articles, somme à encaisser, et QR de la tournée.
- 📲 **QR du livreur** : le livreur le flashe avec l'appareil photo de son téléphone. La tournée s'ouvre dans l'ordre, avec la carte, les n° de bouquets, les heures, les boutons 📞 appeler et 🧭 Y aller (GPS), et ✅ Livré / 🔔 Absent. Elle reste sur le téléphone, même sans réseau.
- 📤 **QR de retour** : en fin de tournée, la boutique le scanne et les commandes passent en « Livrée » ou « Absent ».

### 3 · Paramètres (code)
Boutique (adresse = point de départ, horaires, temps par livraison), véhicules (mode, capacité, rayon, vitesse, critère d'itinéraire, disponible ou non), produits (icône, places, prix), créneaux, équipe (vente, préparation, livraison), QR de configuration, adresse publique, sauvegarde et restauration, export tableur (CSV), démonstration, nettoyage.

## Démonstration
⚙️ → 💾 Données → **🎬 Charger l'exemple** : 16 commandes fictives dans Rennes et autour (Cesson, Saint-Grégoire, Bruz, Pacé, Chantepie, Betton), pour demain et après-demain, et une équipe de 4 personnes. Puis 🧭 Tournées → Demain → Créer les tournées. Le bouton « Retirer l'exemple » enlève ces commandes sans toucher aux vraies.

## Services en ligne (gratuits, sans clé)
| Besoin | Service | Hors connexion |
|---|---|---|
| Adresses → coordonnées | Géoplateforme IGN, Base Adresse Nationale (`data.geopf.fr/geocodage`) | adresse gardée, à localiser plus tard (🔍 Localiser) |
| Temps de trajet et itinéraires vélo / voiture | Valhalla, OpenStreetMap (serveur FOSSGIS `valhalla1.openstreetmap.de`) | vol d'oiseau × 1,35 et vitesse du véhicule |
| Fond de carte | OpenStreetMap (tuiles déjà vues gardées en cache) | points et tracé sur fond vide |
| Navigation du livreur | Google Maps / Waze (liens) | — |

Les serveurs publics demandent un usage raisonnable. Pour une utilisation intensive, `config.js` permet de pointer vers un autre serveur Valhalla.

## Données et RGPD
Tout reste **sur l'appareil** (localStorage). Les QR transportent les données dans la partie `#…` de l'adresse, qui n'est jamais envoyée au serveur.
Le QR du livreur contient les noms, adresses et téléphones des destinataires du jour : ne le diffusez qu'au livreur. Supprimez les anciennes commandes (⚙️ → Données → nettoyage) et faites des sauvegardes régulières.

## Fichiers
| Fichier | Rôle |
|---|---|
| `config.js` | nom, couleurs, version, valeurs par défaut (boutique, véhicules, produits, créneaux), services en ligne |
| `fl-socle.js` | stockage, outils d'affichage, QR (lien ou série défilante en base45), scanner (natif, ZXing, jsQR), sauvegarde |
| `fl-routes.js` | géocodage, matrices de trajets, itinéraires Valhalla, **construction et optimisation des tournées** |
| `fl-commandes.js` | volet 1 : liste, formulaire, préparation, fiche de préparation |
| `fl-tournees.js` | volet 2 : tournées, carte Leaflet, QR du livreur, étiquettes, feuille de route |
| `fl-livreur.js` | écran du livreur (QR flashé) et QR de retour |
| `fl-params.js` | volet 3 : paramètres, démonstration |
| `fl-app.js` | navigation, accueil, actions, réception des QR, impression, démarrage |
| `styles.css` | thème N'EPS (inchangé) · `fleuriste.css` : compléments |
| `lib/` | `qrcode.js` (MIT), `jsQR.js` (Apache-2.0), `zxing-reader.js` et `.wasm` (Apache-2.0), `leaflet/` (BSD-2) |
| `sw.js`, `manifest.webmanifest`, `icons/`, `.gitlab-ci.yml` | PWA et mise en ligne |
