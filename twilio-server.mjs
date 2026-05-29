// ═══════════════════════════════════════════════════════════════════════════
//  GARAGE CRM — SERVEUR TWILIO ACCESS TOKEN
//  Point d'entrée : POST /api/twilio/token
//
//  Stack : Node.js 18+ / Express 4
//  Installation : voir README.md
// ═══════════════════════════════════════════════════════════════════════════

import express from "express";
import cors    from "cors";
import dotenv  from "dotenv";
import twilio  from "twilio";

dotenv.config();

// ── Validation des variables d'environnement au démarrage ─────────────────
const REQUIRED_ENV = [
  "TWILIO_ACCOUNT_SID",
  "TWILIO_API_KEY_SID",
  "TWILIO_API_KEY_SECRET",
  "TWILIO_TWIML_APP_SID",
];

for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`❌  Variable manquante : ${key}`);
    process.exit(1);
  }
}

const {
  TWILIO_ACCOUNT_SID,
  TWILIO_API_KEY_SID,
  TWILIO_API_KEY_SECRET,
  TWILIO_TWIML_APP_SID,
  PORT = "3001",
  // Origines autorisées (séparées par une virgule) :
  // ex: ALLOWED_ORIGINS=http://localhost:5173,https://mongarage.com
  ALLOWED_ORIGINS = "http://localhost:5173",
} = process.env;

const app = express();

// ── Middlewares ────────────────────────────────────────────────────────────
app.use(express.json());
app.use(cors({
  origin: (origin, callback) => {
    // Autorise les appels sans origin (Postman, curl) en dev
    if (!origin) return callback(null, true);
    const allowed = ALLOWED_ORIGINS.split(",").map(o => o.trim());
    if (allowed.includes(origin)) return callback(null, true);
    callback(new Error(`CORS bloqué pour l'origine : ${origin}`));
  },
  methods: ["GET", "POST"],
}));

// ── Health check ───────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── POST /api/twilio/token ─────────────────────────────────────────────────
// Corps attendu (optionnel) : { identity: "nom_agent" }
// Retourne : { token: "eyJ...", identity: "agent_xxx", ttl: 3600 }
app.post("/api/twilio/token", (req, res) => {
  try {
    // Identité de l'agent (utilisée par Twilio pour le routage)
    // On accepte celle envoyée par le frontend, ou on en génère une aléatoire
    const identity =
      (req.body?.identity ?? "")
        .toString()
        .replace(/[^a-zA-Z0-9_\-@.]/g, "")   // caractères autorisés par Twilio
        .slice(0, 64)                           // limite Twilio
      || `agent_${Math.random().toString(36).slice(2, 8)}`;

    const TTL = 3600; // 1 heure — max recommandé pour la sécurité

    // 1. Créer l'AccessToken
    const AccessToken = twilio.jwt.AccessToken;
    const token = new AccessToken(
      TWILIO_ACCOUNT_SID,
      TWILIO_API_KEY_SID,
      TWILIO_API_KEY_SECRET,
      { identity, ttl: TTL }
    );

    // 2. Ajouter le grant Voice (entrant + sortant via TwiML App)
    const VoiceGrant = AccessToken.VoiceGrant;
    const voiceGrant = new VoiceGrant({
      outgoingApplicationSid: TWILIO_TWIML_APP_SID, // SID de votre TwiML App
      incomingAllow: true,                           // autorise les appels entrants
    });
    token.addGrant(voiceGrant);

    console.log(`🔑  Token généré pour : ${identity}`);

    res.json({
      token:    token.toJwt(),
      identity,
      ttl:      TTL,
    });

  } catch (err) {
    console.error("Erreur génération token :", err);
    res.status(500).json({ error: "Impossible de générer le token Twilio." });
  }
});

// ── TwiML Voice Webhook (appels sortants) ─────────────────────────────────
// Configurez ce webhook dans votre TwiML App (Twilio Console) :
//   https://votre-domaine.com/api/twilio/voice
// Twilio appelle ce endpoint lorsqu'un agent passe un appel sortant.
app.post("/api/twilio/voice", (req, res) => {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const twiml = new VoiceResponse();

  const to = req.body?.To ?? "";

  if (!to) {
    twiml.say({ language: "fr-FR" }, "Numéro de destination manquant.");
    return res.type("text/xml").send(twiml.toString());
  }

  const dial = twiml.dial({
    callerId: process.env.TWILIO_CALLER_ID || "",  // votre numéro Twilio
    record:   "record-from-answer-dual",           // enregistrement optionnel
  });

  // Numéro E.164 (ex: +33612345678) ou identité d'un autre agent
  if (to.startsWith("+") || /^\d+$/.test(to)) {
    dial.number(to);
  } else {
    dial.client(to); // appel entre agents (browser-to-browser)
  }

  res.type("text/xml").send(twiml.toString());
});

// ── Démarrage ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅  Serveur Twilio démarré sur http://localhost:${PORT}`);
  console.log(`   POST http://localhost:${PORT}/api/twilio/token`);
  console.log(`   POST http://localhost:${PORT}/api/twilio/voice\n`);
});
