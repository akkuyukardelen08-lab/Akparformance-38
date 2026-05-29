# Akparformance-38
# Garage CRM — Guide d'installation Backend

---

## PARTIE 1 — Base de données Supabase

### Étape 1 — Créer le projet Supabase

1. Allez sur **https://supabase.com** → *New project*
2. Choisissez un nom (ex : `garage-crm`) et une région (Europe West)
3. Notez le mot de passe de la base — vous ne le reverrez plus

### Étape 2 — Récupérer vos clés API

Dans le dashboard Supabase :
**Settings → API** → copiez :
- **Project URL** → `VITE_SUPABASE_URL`
- **anon / public key** → `VITE_SUPABASE_ANON_KEY`

### Étape 3 — Exécuter le script SQL

1. Dans le dashboard : **SQL Editor → New Query**
2. Copiez-collez le contenu de `supabase_schema.sql`
3. Cliquez **Run** (Ctrl+Enter)

✅ Vous devriez voir 4 tables créées : `clients`, `rendez_vous`, `rappels`, `factures`  
✅ Des données de démo sont insérées automatiquement pour tester

### Étape 4 — Configurer le frontend

Dans votre projet frontend, créez un fichier `.env` (ou ajoutez dans `index.html`) :

```
VITE_SUPABASE_URL=https://VOTRE_ID.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

Ou dans `index.html` avant le bundle (pour un déploiement sans Vite) :
```html
<script>
  window.__env__ = {
    VITE_SUPABASE_URL: "https://VOTRE_ID.supabase.co",
    VITE_SUPABASE_ANON_KEY: "eyJ..."
  };
</script>
```

---

## PARTIE 2 — Serveur Twilio (appels WebRTC)

### Étape 1 — Prérequis Twilio

Vous aurez besoin de 4 éléments depuis la **Twilio Console** (https://console.twilio.com) :

| Ce qu'il faut créer | Où le trouver / créer |
|---|---|
| **Account SID** | Dashboard principal (commence par `AC`) |
| **API Key + Secret** | *Account → API Keys & Tokens → Create API key* (type : Standard) |
| **TwiML App SID** | *Voice → Manage → TwiML Apps → Create* (type : Standard) |
| **Numéro de téléphone** | *Phone Numbers → Manage → Buy a number* |

**Configuration de la TwiML App :**
- Voice Configuration → Request URL = `https://VOTRE_DOMAINE.com/api/twilio/voice`
- Méthode = `HTTP POST`

### Étape 2 — Installer le serveur

```bash
# Cloner / copier les fichiers backend dans un dossier
cd twilio-server

# Installer les dépendances
npm install

# Créer le fichier de config
cp .env.example .env
```

Éditez `.env` et remplissez toutes les variables (voir commentaires dans le fichier).

### Étape 3 — Lancer le serveur

```bash
# Développement (redémarre automatiquement si vous modifiez le code)
npm run dev

# Production
npm start
```

Vous devriez voir :
```
✅  Serveur Twilio démarré sur http://localhost:3001
   POST http://localhost:3001/api/twilio/token
   POST http://localhost:3001/api/twilio/voice
```

### Étape 4 — Exposer le serveur publiquement (pour les appels entrants)

Twilio a besoin d'accéder à votre webhook `/api/twilio/voice` depuis Internet.

**En développement — ngrok (gratuit) :**
```bash
# Installer ngrok : https://ngrok.com/download
ngrok http 3001

# Vous obtenez une URL publique type :
# https://abc123.ngrok-free.app

# Mettez à jour votre TwiML App :
# Voice URL = https://abc123.ngrok-free.app/api/twilio/voice
```

**En production :**
Déployez le serveur sur Railway, Render, Fly.io, ou un VPS et utilisez l'URL permanente.

### Étape 5 — Configurer le frontend pour appeler le serveur

Ajoutez dans votre `.env` frontend :
```
VITE_TWILIO_TOKEN_URL=http://localhost:3001/api/twilio/token
```

Et dans votre `index.html` (si vous n'utilisez pas Vite) :
```html
<script>
  window.__env__ = {
    ...
    VITE_TWILIO_TOKEN_URL: "https://VOTRE_DOMAINE.com/api/twilio/token"
  };
</script>
```

---

## Architecture globale

```
┌─────────────────────────────────────────────────┐
│                  NAVIGATEUR                     │
│                                                  │
│  garage-crm.tsx (React)                         │
│    │                                             │
│    ├── useClients / useAgenda / useFactures ─────┼──▶ Supabase REST API
│    │   (CRUD données)                            │    (clients, rdv, factures)
│    │                                             │
│    └── useTwilioDevice ──────────────────────────┼──▶ twilio-server.mjs
│        (appels WebRTC)                           │    POST /api/twilio/token
│                                                  │    POST /api/twilio/voice
└─────────────────────────────────────────────────┘
              │                        │
              ▼                        ▼
       Supabase DB              Twilio Cloud
    (PostgreSQL géré)        (WebRTC / PSTN)
```

---

## Résolution des problèmes fréquents

**"Missing token" dans la console Twilio**
→ Vérifiez que `TWILIO_TWIML_APP_SID` commence bien par `AP` et non `AC`

**Appels entrants qui ne sonnent pas**
→ Vérifiez que `incomingAllow: true` est bien dans le grant, et que le webhook Voice URL est accessible depuis Internet

**CORS bloqué**
→ Ajoutez l'URL de votre frontend dans `ALLOWED_ORIGINS` du `.env` serveur

**Erreur 401 Supabase**
→ Vérifiez que RLS est bien activé et que les politiques `anon` ou `authenticated` correspondent à votre flux de login

**Token Supabase expiré**
→ Par défaut les sessions Supabase durent 1h. Activez le refresh automatique avec `autoRefreshToken: true` si vous intégrez `@supabase/supabase-js`
