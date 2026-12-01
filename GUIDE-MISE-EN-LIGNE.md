# Guide de mise en ligne du site BMGRAPHIC

Ce guide explique, dans l'ordre, tout ce qu'il faut faire pour mettre le site en ligne sur bmgraphic.fr sans mauvaise surprise. Suivez les étapes une par une et cochez au fur et à mesure.

Les commandes à taper sont dans les cadres gris. Copiez-les **une ligne à la fois** dans le terminal du serveur (ne collez jamais une commande dans le fichier `.env`).

---

## Vue d'ensemble

| # | Étape | Qui | Durée |
|---|---|---|---|
| 1 | Créer les comptes et récupérer les infos (e-mail, Mollie, Realisaprint, médiateur) | Vous | 1 à 5 jours (validations) |
| 2 | Récupérer le mot de passe sudo du serveur | Vous | 10 min |
| 3 | Copier le site sur le serveur | Vous | 10 min |
| 4 | Créer le fichier de réglages `.env` | Vous | 5 min |
| 5 | Démarrer le site et le tester en mode test | Vous | 20 min |
| 6 | Faire pointer bmgraphic.fr vers le serveur | Vous | 10 min + attente DNS |
| 7 | Activer le HTTPS (cadenas) | Vous | 5 min |
| 8 | Passer en production (vrais paiements) | Vous | 10 min |
| 9 | Sécuriser le serveur et activer les sauvegardes | Vous | 15 min |
| 10 | Remplir le site (photos, produits, horaires) | Vous | à votre rythme |

---

## Étape 1 : les comptes et informations à préparer

### 1.1 L'adresse commande@bmgraphic.fr

Tous les e-mails du site passent par **commande@bmgraphic.fr** (boîte Zoho Mail, formule payante) : envoi des confirmations aux clients, alertes de commande et de devis, adresse affichée sur le site.

1. Dans Zoho (accounts.zoho.eu, connecté **en tant que commande@bmgraphic.fr**) : **Sécurité > Mots de passe spécifiques aux applications > Générer**, nommez-le « Site BMGRAPHIC ».
2. Les **paramètres SMTP** (envoi d'e-mails) à mettre dans `.env` :
   - `SMTP_HOST=smtp.zoho.eu`
   - `SMTP_PORT=587` et `SMTP_SECURE=0` (la connexion est chiffrée automatiquement ; le port 587 est ouvert depuis le serveur)
   - `SMTP_USER=commande@bmgraphic.fr`
   - `SMTP_PASSWORD=` le mot de passe d'application de l'étape 1
3. L'identifiant et l'expéditeur (`MAIL_FROM`) doivent être **la même boîte** : Zoho refuse d'envoyer depuis commande@ avec le compte d'une autre boîte (erreur « Sender is not allowed to relay emails »).

> ⚠️ **Important** : si votre messagerie est déjà liée au domaine, ne touchez jamais aux enregistrements **MX** du domaine à l'étape 6, sinon les e-mails ne marcheront plus.

### 1.2 Mollie (paiement en ligne)

1. Créez un compte sur mollie.com (choisir « Entreprise », pays France).
2. Mollie vous demande : le Kbis, une pièce d'identité du dirigeant (Mehdi Bouzouidja), l'IBAN de la société et l'adresse du site (`https://bmgraphic.fr`).
3. Dans **Développeurs > Clés API**, copiez la **clé de test** (commence par `test_`). La clé live (`live_`) ne sera utilisée qu'à l'étape 8, une fois le compte validé.
4. Activez les moyens de paiement voulus : carte bancaire, Apple Pay, et éventuellement PayPal ou virement.
5. Les tarifs à jour sont sur la page « Tarifs » de Mollie. Il n'y a ni abonnement ni frais fixes mensuels.

Vous n'avez rien à configurer côté « webhook » : le site le donne à Mollie automatiquement à chaque paiement.

### 1.3 Realisaprint

Écrivez à Realisaprint (votre contact API) pour demander :

1. **Une nouvelle clé API.** L'ancienne a été copiée dans une conversation, il faut la considérer comme exposée. Demandez à la changer.
2. **Le passage en production** de la boutique 181 (le compte est actuellement en mode TEST, les commandes n'y sont pas fabriquées).
3. **L'accès à la fonction `create_order`**, pour que les commandes payées partent automatiquement chez eux.
4. **Un accès FTP** (hôte, identifiant, mot de passe) pour envoyer les fichiers d'impression automatiquement. Sans FTP, le site fonctionne quand même : vous déposez les fichiers vous-même sur leur site, l'admin vous indique quoi faire.
5. **Confirmer les numéros produit / stock** des stickers et du roll-up (les numéros actuels, 247/1100 et 410/1300, sont provisoires). Vous pouvez aussi les vérifier vous-même dans l'admin, menu Catalogue > « Ajouter depuis Realisaprint ».
6. **Le BAT** (bon à tirer) : demandez son prix et son délai. Notre conseil : ne pas l'activer au début (`REALISAPRINT_BAT=0`). Chaque fichier est déjà contrôlé par Realisaprint, et vous pourrez l'activer plus tard si des clients le demandent.

### 1.4 Le médiateur de la consommation (obligatoire)

Toute entreprise qui vend en ligne à des particuliers doit adhérer à un médiateur de la consommation et afficher ses coordonnées (amende jusqu'à 15 000 € sinon).

1. Choisissez un médiateur agréé dans la liste officielle (site du ministère de l'Économie, rubrique « médiateurs de la consommation »). Les tarifs pour une petite entreprise sont de l'ordre de quelques dizaines d'euros par an.
2. Notez son **nom et son adresse web**, vous les mettrez dans `COMPANY_MEDIATOR` à l'étape 4.

### 1.5 Le téléphone et les horaires

Ils s'affichent dans l'en-tête, la page Contact et le pied de page. Préparez-les au format que vous voulez voir sur le site, par exemple `04 91 00 00 00` et `Lun–ven 9h–18h, sam. 10h–13h`.

---

## Étape 2 : récupérer le mot de passe sudo

`sudo` est nécessaire une seule fois pour l'étape 7 (HTTPS) et l'étape 9 (pare-feu). Sur DigitalOcean :

1. Connectez-vous sur cloud.digitalocean.com et ouvrez votre Droplet (VOTRE_IP_SERVEUR).
2. Menu **Access** > **Reset root password**. DigitalOcean envoie un nouveau mot de passe root par e-mail (le serveur redémarre, le site et vos autres applications aussi, quelques secondes).
3. Menu **Access** > **Launch Droplet Console**, connectez-vous en `root` avec ce mot de passe (il vous sera demandé de le changer).
4. Redonnez un mot de passe à votre utilisateur :

   ```
   passwd utilisateur
   ```

5. Notez ce mot de passe dans un gestionnaire de mots de passe. Vous pouvez fermer la console.

---

## Étape 3 : copier le site sur le serveur

Sur **votre ordinateur**, dans le dossier où se trouve `bmgraphic-site.tar.gz` :

```
scp bmgraphic-site.tar.gz utilisateur@VOTRE_IP_SERVEUR:~
```

Puis connectez-vous au serveur :

```
ssh utilisateur@VOTRE_IP_SERVEUR
```

**Première installation** (le dossier n'existe pas encore) :

```
mkdir -p ~/bmgraphic-site
tar -xzf ~/bmgraphic-site.tar.gz -C ~/bmgraphic-site
cd ~/bmgraphic-site
```

**Mise à jour** (le site est déjà installé) : l'archive ne contient ni `.env` ni `data/`, vos réglages, commandes et fichiers sont donc conservés.

```
cd ~/bmgraphic-site
tar -xzf ~/bmgraphic-site.tar.gz
```

Pour cette nouvelle version, ajoutez à la fin de votre `.env` les lignes nouvelles (voir 4.3).

---

## Étape 4 : le fichier de réglages `.env`

### 4.1 Création automatique (première installation uniquement)

```
bash deploy/setup-env.sh
```

Le script génère les secrets et vous pose quelques questions (domaine, clé Realisaprint, clé Mollie **de test**, e-mail, téléphone, horaires). À la fin il affiche **le mot de passe de l'admin : notez-le**.

> Relancer ce script crée un nouveau `.env` (l'ancien est gardé sous `.env.old-…`). Pour modifier un réglage, utilisez plutôt `nano .env`.

### 4.2 Compléter à la main

```
nano .env
```

(Flèches pour se déplacer, `Ctrl+O` puis Entrée pour enregistrer, `Ctrl+X` pour quitter.)

Vérifiez ou remplissez ces lignes :

| Réglage | Valeur pour commencer |
|---|---|
| `REALISAPRINT_MOCK` | `0` (vraies données Realisaprint) |
| `REALISAPRINT_SHOP_ID` | `181` |
| `REALISAPRINT_API_KEY` | la **nouvelle** clé |
| `REALISAPRINT_AUTO_ORDER` | `0` pour l'instant (passer à `1` à l'étape 8) |
| `REALISAPRINT_BAT` | `0` |
| `REALISAPRINT_FTP_HOST`, `_USER`, `_PASSWORD` | si Realisaprint vous a donné l'accès FTP |
| `PAYMENT_PROVIDER` | `mollie` |
| `MOLLIE_API_KEY` | la clé `test_…` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | les paramètres de l'étape 1.1 |
| `MAIL_FROM` | `BMGRAPHIC <commande@bmgraphic.fr>` |
| `ADMIN_EMAIL`, `COMPANY_EMAIL` | `commande@bmgraphic.fr` (alertes de commande et de devis, adresse affichée sur le site) |
| `COMPANY_PHONE`, `COMPANY_HOURS` | téléphone et horaires |
| `COMPANY_MEDIATOR` | nom et site du médiateur (étape 1.4) |
| `PRICE_MULTIPLIER` | `2` (prix Realisaprint × 2) |

Ne partagez jamais ce fichier et ne l'envoyez à personne : il contient vos clés.

### 4.3 Si vous mettez à jour une installation existante

Ajoutez ces lignes à la fin de votre `.env` si elles n'y sont pas :

```
COMPANY_HOURS=Lun–ven 9h–18h
SOCIAL_FACEBOOK=
SOCIAL_INSTAGRAM=
SOCIAL_WHATSAPP=
```

Les réseaux sociaux vides utilisent vos pages Facebook et Instagram actuelles. Mettez `-` pour masquer un réseau, ou un lien WhatsApp du type `https://wa.me/33600000000`.

---

## Étape 5 : démarrer le site et le tester

### 5.1 Donner le dossier de données au site

Une seule fois, avec sudo :

```
sudo chown 1000:1000 data
```

### 5.2 Démarrer

```
docker compose up -d --build
```

La première fois, la construction prend 2 à 5 minutes. Vérifiez ensuite :

```
docker compose ps
curl http://127.0.0.1:3100/healthz
```

Vous devez voir `healthy` (ou `Up`) et `{"ok":true,…}`.

### 5.3 Voir le site avant de changer le domaine

Depuis votre ordinateur, ouvrez un tunnel :

```
ssh -L 3100:127.0.0.1:3100 utilisateur@VOTRE_IP_SERVEUR
```

et ouvrez `http://localhost:3100` dans votre navigateur. Laissez le terminal ouvert pendant les tests.

### 5.4 Faire une commande test complète

1. Choisissez des cartes de visite, cliquez sur « Calculer mon prix ».
   Comptez 15 à 30 secondes : Realisaprint impose 15 secondes entre deux appels, c'est normal.
2. Ajoutez au panier, téléchargez le gabarit, déposez un PDF.
3. Passez commande avec vos coordonnées. Mollie (mode test) affiche une page de paiement factice : choisissez « Paid ».
4. Vous revenez sur la page de commande : statut **Payée**, la facture est disponible.
5. Allez sur `/admin` (identifiant `admin` et le mot de passe noté à l'étape 4). La commande est dans la liste.
6. Testez aussi le formulaire **Devis** et le formulaire **Contact** : vous devez recevoir un e-mail sur `ADMIN_EMAIL`.

Si un e-mail n'arrive pas, vérifiez les réglages SMTP puis regardez les journaux (voir « En cas de problème »).

---

## Étape 6 : faire pointer bmgraphic.fr vers le serveur

Le nouveau site remplace l'actuel bmgraphic.fr. Chez le fournisseur du domaine, dans la **zone DNS** :

1. Modifiez (ou créez) l'enregistrement **A** pour `bmgraphic.fr` (souvent noté `@`) → `VOTRE_IP_SERVEUR`.
2. Modifiez (ou créez) l'enregistrement **A** pour `www` → `VOTRE_IP_SERVEUR`. S'il existe un **CNAME** pour `www`, supprimez-le et remplacez-le par ce A.
3. S'il existe des enregistrements **AAAA** (IPv6) pour `@` ou `www`, supprimez-les.
4. **Ne touchez pas** aux enregistrements MX, TXT (SPF, DKIM) ni à ceux de la messagerie.

La prise en compte prend de quelques minutes à quelques heures. Pour vérifier, sur le serveur :

```
getent hosts bmgraphic.fr www.bmgraphic.fr
```

Les deux lignes doivent afficher `VOTRE_IP_SERVEUR`. Pendant ce temps, l'ancien site reste visible pour certains visiteurs : c'est normal.

---

## Étape 7 : activer le HTTPS (le cadenas)

Quand l'étape 6 est confirmée, sur le serveur :

```
cd ~/bmgraphic-site
bash deploy/install-nginx.sh bmgraphic.fr commande@bmgraphic.fr
```

Le script configure le nginx déjà présent sur le serveur (vos autres applications ne sont pas touchées), installe certbot si besoin et obtient un certificat gratuit Let's Encrypt, renouvelé automatiquement.

Ouvrez `https://bmgraphic.fr` : le site doit s'afficher avec le cadenas.

---

## Étape 8 : passer en production

À faire quand Mollie a validé votre compte et que Realisaprint a passé la boutique en production.

```
nano .env
```

- `MOLLIE_API_KEY=live_…` (la clé live)
- `REALISAPRINT_AUTO_ORDER=1` si Realisaprint vous a donné l'accès à `create_order` (sinon laissez `0` et utilisez le bouton « Envoyer à Realisaprint » de l'admin)
- vérifiez `BASE_URL=https://bmgraphic.fr`

Puis :

```
docker compose up -d
```

Faites une **vraie petite commande** (par exemple 50 cartes de visite) et payez-la avec votre carte. Vérifiez qu'elle arrive chez Realisaprint et que la facture est correcte. Vous pouvez ensuite vous la rembourser depuis le tableau de bord Mollie.

---

## Étape 9 : sécurité et sauvegardes

### 9.1 Pare-feu

Regardez d'abord l'état actuel :

```
sudo ufw status
```

S'il est **inactif**, attention : vos autres applications éventuelles doivent rester accessibles. Si vous y accédez par une adresse avec un numéro de port (par exemple `http://VOTRE_IP_SERVEUR:8069`), autorisez ce port avant d'activer le pare-feu :

```
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw allow 8069/tcp
sudo ufw enable
```

(N'ajoutez la ligne `8069` que si vous utilisez ce port directement.)

### 9.2 Mises à jour du système

```
sudo apt update && sudo apt upgrade -y
```

Ubuntu 20.04 n'a plus de mises à jour de sécurité standard depuis mai 2025. Deux solutions : activer **Ubuntu Pro** (gratuit jusqu'à 5 machines, `sudo pro attach`) ou, mieux, prévoir le passage à Ubuntu 24.04 un jour calme, après une sauvegarde complète (DigitalOcean propose des « snapshots »).

### 9.3 Sauvegardes automatiques

```
crontab -e
```

Ajoutez cette ligne à la fin, enregistrez et quittez :

```
15 3 * * * /home/utilisateur/bmgraphic-site/deploy/backup.sh >> /home/utilisateur/bmgraphic-backup.log 2>&1
```

Chaque nuit à 3 h 15, la base (commandes, factures) et les fichiers clients sont sauvegardés dans `~/bmgraphic-backups` (30 jours gardés). Une fois par mois, copiez la dernière sauvegarde sur votre ordinateur :

```
scp "utilisateur@VOTRE_IP_SERVEUR:~/bmgraphic-backups/*.tar.gz" .
```

Activez aussi les **Backups** DigitalOcean sur le Droplet (option payante, environ 20 % du prix du serveur) pour pouvoir tout restaurer en un clic.

---

## Étape 10 : remplir et faire vivre le site

Tout se fait sur `https://bmgraphic.fr/admin`.

- **Photos des produits** : téléchargez vos photos depuis Facebook ou Instagram (ou utilisez les originaux), puis Catalogue > « Modifier » > Photo. Format conseillé : paysage 4:3, au moins 1200 × 900 pixels, JPG ou WebP.
- **Ajouter un produit** : Catalogue > « Ajouter depuis Realisaprint », choisissez le produit et le support, donnez un titre, une catégorie (elle crée automatiquement l'entrée du menu), une description et une photo. Le champ « Badge » affiche une étiquette comme « Nouveau ».
- **Prix « à partir de »** : calculés automatiquement chaque jour. Après un changement, cliquez sur « Recalculer les prix à partir de » (environ 30 secondes par produit).
- **Logo** : Catalogue > Logo, si vous voulez le remplacer.
- **Commandes** : chaque commande payée apparaît dans « Commandes ». Si l'envoi automatique est désactivé, ouvrez-la et cliquez sur « Envoyer à Realisaprint ». Les statuts de fabrication et le suivi colis se mettent à jour toutes les 30 minutes.
- **Messages et devis** : menu « Messages ». Les demandes de devis (services hors catalogue) sont marquées « Devis », avec la pièce jointe du client.

---

## Obligations légales à garder en tête

- **Médiateur** : à renseigner (étape 1.4) avant la mise en ligne.
- **CGV** : relisez la page `/cgv` (délais, réclamations). Elle contient déjà les mentions obligatoires (garantie légale, absence de rétractation pour les produits personnalisés).
- **Facturation électronique** : depuis le 1er septembre 2026, toutes les entreprises doivent pouvoir **recevoir** des factures électroniques via une plateforme agréée. À partir du 1er septembre 2027, les PME comme BMGRAPHIC devront aussi **émettre** leurs factures entre professionnels (B2B) par une plateforme agréée et transmettre les données de leurs ventes aux particuliers (e-reporting). Choisissez dès maintenant une plateforme agréée (votre banque ou votre expert-comptable peut vous en proposer). Les factures du site restent valables pour les particuliers ; pour les clients professionnels, il faudra les déposer aussi sur la plateforme à partir de septembre 2027.
- **Police d'écriture du slogan (Holimount)** : vérifiez que votre licence autorise l'usage sur un site web. Sinon, dites-le-nous et nous la remplacerons par une police libre.
- **Cookies** : le site n'utilise que des cookies nécessaires, aucun bandeau de consentement n'est obligatoire. Si vous ajoutez Google Analytics ou un pixel Facebook plus tard, il faudra un vrai bandeau de consentement.

---

## Mettre à jour le site plus tard

Recevez la nouvelle archive, puis :

```
scp bmgraphic-site.tar.gz utilisateur@VOTRE_IP_SERVEUR:~
ssh utilisateur@VOTRE_IP_SERVEUR
cd ~/bmgraphic-site
tar -xzf ~/bmgraphic-site.tar.gz
docker compose up -d --build
```

Vos réglages, commandes, factures et fichiers ne sont pas touchés.

---

## En cas de problème

| Problème | À faire |
|---|---|
| Voir ce qui se passe | `docker compose logs --tail=100 web` |
| Redémarrer le site | `docker compose restart web` |
| Le site ne répond plus | `docker compose ps` puis `docker compose up -d` |
| « 502 Bad Gateway » | le site ne tourne pas : voir les deux lignes ci-dessus |
| Le prix ne se calcule pas | clé API Realisaprint, `REALISAPRINT_MOCK=0`, et les journaux |
| Les e-mails n'arrivent pas | réglages SMTP, puis les journaux (lignes `[mail]`) |
| Le paiement échoue | clé Mollie (test ou live) et le tableau de bord Mollie |
| « Permission denied » sur `data` | `sudo chown -R 1000:1000 data` |
| Le certificat HTTPS échoue | le domaine pointe-t-il vers le serveur ? (étape 6) |

Après chaque modification du `.env`, relancez `docker compose up -d` pour qu'elle soit prise en compte.
