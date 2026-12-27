const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const nodemailer = require("nodemailer");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

const app = express();
// Confiar únicamente en proxies locales/privados (p. ej. Traefik en Easypanel), nunca en IPs públicas arbitrarias
app.set("trust proxy", ["loopback", "linklocal", "uniquelocal"]);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(cors());

const PORT = process.env.PORT || 3000;
const PUBLIC_API_URL = (process.env.PUBLIC_API_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");

// Secretos criptográficos: nunca usar literales fijos ni reutilizar contraseñas de BD/SMTP
function resolveSecret(envName) {
  const value = process.env[envName];
  if (value && value.length >= 16) {
    return value;
  }
  console.warn(`[WARN] ${envName} no está configurado (o es muy corto). Se usará un secreto efímero para esta ejecución.`);
  return crypto.randomBytes(32).toString("hex");
}

const APPROVAL_SECRET = resolveSecret("APPROVAL_SECRET");
const SESSION_SECRET = resolveSecret("SESSION_SECRET");
const ADMIN_API_KEY = process.env.ADMIN_API_KEY || "";

// Rate limiters para proteger endpoints (CodeQL js/missing-rate-limiting)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas solicitudes. Intenta de nuevo en unos minutos." },
});

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas solicitudes de pago. Intenta de nuevo en unos minutos." },
});

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeEqualHexOrUtf8(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(pin), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPin(pin, storedHash) {
  if (!storedHash || typeof storedHash !== "string" || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  const derivedHex = crypto.scryptSync(String(pin), salt, 64).toString("hex");
  return safeEqualHexOrUtf8(derivedHex, expectedHex);
}

function createSessionToken(userId) {
  const issuedAt = Date.now().toString();
  const payload = `${userId}.${issuedAt}`;
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userIdStr, issuedAtStr, sig] = parts;
  const userId = parseInt(userIdStr, 10);
  if (isNaN(userId) || userId <= 0 || !/^\d+$/.test(issuedAtStr)) return null;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(`${userIdStr}.${issuedAtStr}`)
    .digest("hex");
  if (!safeEqualHexOrUtf8(sig, expectedSig)) return null;
  return { id: userId };
}

function extractBearerToken(req) {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== "string" || !auth.startsWith("Bearer ")) return null;
  return auth.slice(7).trim();
}

function authenticateUser(req, res, next) {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified) {
    return res.status(401).json({ error: "Sesión no válida o expirada." });
  }
  req.authUser = verified;
  next();
}

function authenticateAdmin(req, res, next) {
  if (!ADMIN_API_KEY) {
    return res.status(503).json({ error: "Endpoint administrativo deshabilitado." });
  }
  const providedKey = typeof req.headers["x-admin-key"] === "string" ? req.headers["x-admin-key"] : "";
  if (!safeEqualHexOrUtf8(providedKey, ADMIN_API_KEY)) {
    return res.status(403).json({ error: "No autorizado." });
  }
  next();
}

function createApprovalSignature(paymentId, attemptId, action) {
  return crypto
    .createHmac("sha256", APPROVAL_SECRET)
    .update(`${paymentId}:${attemptId || ""}:${action}`)
    .digest("hex");
}

function verifyApprovalSignature(paymentId, attemptId, action, signature) {
  if (!signature || typeof signature !== "string") return false;
  const expected = createApprovalSignature(paymentId, attemptId, action);
  return safeEqualHexOrUtf8(signature, expected);
}

// Configurar transportador de Nodemailer con Gmail
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS,
  },
});

// Configuración de conexión a MySQL
const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
};

let db;

async function initDatabase() {
  try {
    db = await mysql.createPool(dbConfig);
    console.log("[Backend] Conectado a MySQL");

    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        phone VARCHAR(64) UNIQUE NOT NULL,
        cargo_nivel VARCHAR(50),
        pin_hash VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const [userPinCol] = await db.query("SHOW COLUMNS FROM users LIKE 'pin_hash'");
    if (userPinCol.length === 0) {
      await db.query("ALTER TABLE users ADD COLUMN pin_hash VARCHAR(255) AFTER cargo_nivel");
      console.log("[Backend] Columna pin_hash añadida a tabla users");
    }

    await db.query(`
      CREATE TABLE IF NOT EXISTS questions (
        id VARCHAR(50) PRIMARY KEY,
        enunciado TEXT NOT NULL,
        opciones JSON NOT NULL,
        respuesta_correcta VARCHAR(255) NOT NULL,
        tipo VARCHAR(50),
        nivel_cargo JSON,
        ejes_tematicos JSON,
        retroalimentacion_normativa TEXT,
        vigencia_normativa DATE
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS attempts (
        id VARCHAR(100) PRIMARY KEY,
        user_id INT,
        score INT,
        total_questions INT,
        percentage INT,
        passed BOOLEAN,
        is_paid BOOLEAN DEFAULT FALSE,
        answers JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        attempt_id VARCHAR(100),
        user_id INT,
        transaction_reference VARCHAR(100) UNIQUE,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (attempt_id) REFERENCES attempts(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    const [paymentUserCol] = await db.query("SHOW COLUMNS FROM payments LIKE 'user_id'");
    if (paymentUserCol.length === 0) {
      await db.query("ALTER TABLE payments ADD COLUMN user_id INT AFTER attempt_id");
      console.log("[Backend] Columna user_id añadida a tabla payments");
    }

    const [existingQuestions] = await db.query("SELECT COUNT(*) as count FROM questions");
    if (existingQuestions[0].count === 0) {
      const seedData = JSON.parse(fs.readFileSync(path.join(__dirname, "questions-seed.json"), "utf8"));
      for (const q of seedData) {
        await db.query(
          "INSERT INTO questions (id, enunciado, opciones, respuesta_correcta, tipo, nivel_cargo, ejes_tematicos, retroalimentacion_normativa, vigencia_normativa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            q.id,
            q.enunciado,
            JSON.stringify(q.opciones),
            q.respuesta_correcta,
            q.type || "conocimientos",
            JSON.stringify(q.nivel_cargo),
            JSON.stringify(q.ejes_tematicos),
            q.retroalimentacion_normativa,
            q.vigencia_normativa,
          ]
        );
      }
      console.log(`[Backend] Se cargaron ${seedData.length} preguntas desde questions-seed.json a MySQL`);
    }

    console.log("[Backend] Tablas verificadas/creadas y datos semilla cargados");
  } catch (error) {
    console.error("[Backend] Error inicializando base de datos:", error);
  }
}

initDatabase();

async function userHasVerifiedPayment(numericUserId) {
  const [paidRows] = await db.query(
    `SELECT COUNT(*) as paidCount
     FROM payments p
     LEFT JOIN attempts a ON p.attempt_id = a.id
     WHERE (p.user_id = ? OR a.user_id = ?) AND p.status = 'verified'`,
    [numericUserId, numericUserId]
  );
  return paidRows[0].paidCount > 0;
}

async function getTodayUnpaidQuestionsCount(numericUserId) {
  const today = new Date().toISOString().split("T")[0];
  const [rows] = await db.query(
    "SELECT SUM(total_questions) as total FROM attempts WHERE user_id = ? AND DATE(created_at) = ? AND is_paid = FALSE",
    [numericUserId, today]
  );
  return rows[0].total || 0;
}

// Endpoint de salud
app.get("/api/v1/health", apiLimiter, async (req, res) => {
  try {
    const [rows] = await db.query("SELECT COUNT(*) as count FROM questions");
    res.json({
      status: "ok",
      app: "Simulacro PGN Backend",
      totalQuestionsInDatabase: rows[0].count,
      timestamp: new Date(),
    });
  } catch (error) {
    console.error("[Backend] Error en /health:", error);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Crear sesión de invitado única por dispositivo
app.post("/api/v1/users/guest", apiLimiter, async (req, res) => {
  try {
    const guestPhone = `g-${crypto.randomBytes(8).toString("hex")}`;
    const [result] = await db.query("INSERT INTO users (phone) VALUES (?)", [guestPhone]);
    const user = { id: result.insertId, phone: guestPhone, cargo_nivel: null };
    const token = createSessionToken(user.id);
    res.json({ success: true, user, token });
  } catch (error) {
    console.error("[Backend] Error creando sesión de invitado:", error);
    res.status(500).json({ error: "No se pudo inicializar la sesión." });
  }
});

// Registrar o actualizar perfil de usuario con PIN de seguridad
app.post("/api/v1/users/register", apiLimiter, async (req, res) => {
  const phone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
  const cargoNivel = typeof req.body.cargo_nivel === "string" ? req.body.cargo_nivel.trim() : null;
  const pin = typeof req.body.pin === "string" ? req.body.pin.trim() : "";

  if (!phone || phone.length < 7 || phone.length > 20) {
    return res.status(400).json({ error: "Ingresa un número de teléfono válido." });
  }
  if (!pin || pin.length < 4 || pin.length > 20) {
    return res.status(400).json({ error: "El PIN de seguridad debe tener entre 4 y 20 caracteres." });
  }

  const currentAuth = verifySessionToken(extractBearerToken(req));

  try {
    const [existingRows] = await db.query(
      "SELECT id, phone, cargo_nivel, pin_hash FROM users WHERE phone = ?",
      [phone]
    );

    let userRecord;

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      if (existing.pin_hash) {
        if (!verifyPin(pin, existing.pin_hash)) {
          return res.status(401).json({ error: "PIN incorrecto para este número de teléfono." });
        }
      } else if (!currentAuth || currentAuth.id !== existing.id) {
        return res.status(401).json({ error: "Esta cuenta requiere autenticación previa para vincular un PIN." });
      }

      const updatedPinHash = existing.pin_hash || hashPin(pin);
      await db.query("UPDATE users SET cargo_nivel = ?, pin_hash = ? WHERE id = ?", [
        cargoNivel,
        updatedPinHash,
        existing.id,
      ]);
      userRecord = { id: existing.id, phone: existing.phone, cargo_nivel: cargoNivel };
    } else if (currentAuth) {
      const [guestRows] = await db.query("SELECT id, phone FROM users WHERE id = ?", [currentAuth.id]);
      if (guestRows.length > 0 && String(guestRows[0].phone).startsWith("g-")) {
        await db.query("UPDATE users SET phone = ?, cargo_nivel = ?, pin_hash = ? WHERE id = ?", [
          phone,
          cargoNivel,
          hashPin(pin),
          currentAuth.id,
        ]);
        userRecord = { id: currentAuth.id, phone, cargo_nivel: cargoNivel };
      } else {
        const [inserted] = await db.query(
          "INSERT INTO users (phone, cargo_nivel, pin_hash) VALUES (?, ?, ?)",
          [phone, cargoNivel, hashPin(pin)]
        );
        userRecord = { id: inserted.insertId, phone, cargo_nivel: cargoNivel };
      }
    } else {
      const [inserted] = await db.query(
        "INSERT INTO users (phone, cargo_nivel, pin_hash) VALUES (?, ?, ?)",
        [phone, cargoNivel, hashPin(pin)]
      );
      userRecord = { id: inserted.insertId, phone, cargo_nivel: cargoNivel };
    }

    const token = createSessionToken(userRecord.id);
    res.json({ success: true, user: userRecord, token });
  } catch (error) {
    console.error("[Backend] Error al registrar usuario:", error);
    res.status(500).json({ error: "Error al registrar usuario." });
  }
});

// Consultar preguntas (requiere sesión autenticada y aplica reglas por modo)
app.get("/api/v1/questions", apiLimiter, authenticateUser, async (req, res) => {
  const { type, limit, cargo, eje, mode } = req.query;
  const normalizedMode = mode === "simulacro" ? "simulacro" : "study";

  try {
    if (normalizedMode === "study") {
      const hasVerifiedPayment = await userHasVerifiedPayment(req.authUser.id);
      if (!hasVerifiedPayment) {
        const totalToday = await getTodayUnpaidQuestionsCount(req.authUser.id);
        if (totalToday >= 20) {
          return res.status(403).json({
            error: "Has alcanzado el límite gratuito de estudio de hoy.",
            limitReached: true,
            isPaid: false,
          });
        }
      }
    }

    let query = "SELECT * FROM questions WHERE 1=1";
    const params = [];

    if (type === "comportamentales") {
      query += " AND (tipo = 'comportamentales' OR JSON_CONTAINS(ejes_tematicos, '\"comportamental\"'))";
    } else if (type === "conocimientos") {
      query += " AND tipo != 'comportamentales' AND NOT JSON_CONTAINS(ejes_tematicos, '\"comportamental\"')";
    }

    if (cargo && typeof cargo === "string") {
      query += " AND JSON_CONTAINS(nivel_cargo, ?)";
      params.push(JSON.stringify(cargo));
    }

    if (eje && typeof eje === "string") {
      query += " AND JSON_CONTAINS(ejes_tematicos, ?)";
      params.push(JSON.stringify(eje));
    }

    query += " ORDER BY RAND()";

    let finalLimit = parseInt(limit, 10);
    if (isNaN(finalLimit) || finalLimit <= 0) {
      finalLimit = type === "conocimientos" ? 100 : type === "comportamentales" ? 60 : 100;
    }
    finalLimit = Math.min(finalLimit, 100);
    query += " LIMIT ?";
    params.push(finalLimit);

    const [questions] = await db.query(query, params);

    const parsedQuestions = questions.map((q) => {
      const baseQuestion = {
        id: q.id,
        enunciado: q.enunciado,
        opciones: typeof q.opciones === "string" ? JSON.parse(q.opciones) : q.opciones,
        tipo: q.tipo,
        nivel_cargo: typeof q.nivel_cargo === "string" ? JSON.parse(q.nivel_cargo) : q.nivel_cargo,
        ejes_tematicos: typeof q.ejes_tematicos === "string" ? JSON.parse(q.ejes_tematicos) : q.ejes_tematicos,
        vigencia_normativa: q.vigencia_normativa,
      };

      // En modo simulacro no se exponen las respuestas ni la retroalimentación antes de enviar el examen
      if (normalizedMode === "study") {
        baseQuestion.respuesta_correcta = q.respuesta_correcta;
        baseQuestion.retroalimentacion_normativa = q.retroalimentacion_normativa;
      }

      return baseQuestion;
    });

    res.json({
      totalAvailable: parsedQuestions.length,
      selectedCount: parsedQuestions.length,
      tipoPrueba: type || "general",
      questions: parsedQuestions,
    });
  } catch (error) {
    console.error("[Backend] Error consultando preguntas:", error);
    res.status(500).json({ error: "Error consultando preguntas." });
  }
});

// Agregar o actualizar pregunta (Administración autenticada por x-admin-key)
app.post("/api/v1/questions", apiLimiter, authenticateAdmin, async (req, res) => {
  const q = req.body;

  if (!q.id || !q.enunciado || !q.respuesta_correcta) {
    return res.status(400).json({ error: "Faltan campos obligatorios." });
  }

  try {
    await db.query(
      `INSERT INTO questions (id, enunciado, opciones, respuesta_correcta, tipo, nivel_cargo, ejes_tematicos, retroalimentacion_normativa, vigencia_normativa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
       enunciado=VALUES(enunciado), opciones=VALUES(opciones), respuesta_correcta=VALUES(respuesta_correcta),
       tipo=VALUES(tipo), nivel_cargo=VALUES(nivel_cargo), ejes_tematicos=VALUES(ejes_tematicos),
       retroalimentacion_normativa=VALUES(retroalimentacion_normativa), vigencia_normativa=VALUES(vigencia_normativa)`,
      [
        q.id,
        q.enunciado,
        JSON.stringify(q.opciones),
        q.respuesta_correcta,
        q.type || "conocimientos",
        JSON.stringify(q.nivel_cargo),
        JSON.stringify(q.ejes_tematicos),
        q.retroalimentacion_normativa,
        q.vigencia_normativa,
      ]
    );

    res.json({ success: true, message: "Pregunta guardada exitosamente en MySQL" });
  } catch (error) {
    console.error("[Backend] Error al guardar pregunta:", error);
    res.status(500).json({ error: "Error al guardar pregunta." });
  }
});

// Verificar límite de estudio (20 preguntas cada 24 horas) usando siempre el usuario autenticado
app.get("/api/v1/study-limit", apiLimiter, authenticateUser, async (req, res) => {
  const numericUserId = req.authUser.id;

  try {
    const hasVerifiedPayment = await userHasVerifiedPayment(numericUserId);

    if (hasVerifiedPayment) {
      return res.json({
        userId: numericUserId,
        totalQuestions24h: 0,
        limitReached: false,
        limit: 20,
        canAttemptMore: true,
        isPaid: true,
      });
    }

    const totalToday = await getTodayUnpaidQuestionsCount(numericUserId);
    const limitReached = totalToday >= 20;

    res.json({
      userId: numericUserId,
      totalQuestions24h: totalToday,
      limitReached,
      limit: 20,
      canAttemptMore: !limitReached,
      isPaid: false,
    });
  } catch (error) {
    console.error("[Backend] Error verificando límite de estudio:", error);
    res.status(500).json({ error: "Error verificando límite de estudio." });
  }
});

// Enviar examen y calificar usando siempre el usuario autenticado
app.post("/api/v1/exams/submit", apiLimiter, authenticateUser, async (req, res) => {
  const numericUserId = req.authUser.id;
  const { answers, mode } = req.body;

  if (!Array.isArray(answers) || answers.length > 200) {
    return res.status(400).json({ error: "Formato de respuestas inválido." });
  }

  try {
    const [questionsFromDb] = await db.query("SELECT id, respuesta_correcta FROM questions");
    const answerKey = new Map(questionsFromDb.map((item) => [String(item.id), item.respuesta_correcta]));

    let correctCount = 0;
    const evaluatedAnswers = answers.map((ans) => {
      const qId = String(ans?.questionId ?? "");
      const selected = String(ans?.selectedOption ?? "");
      const isCorrect = answerKey.get(qId) === selected;
      if (isCorrect) correctCount++;
      return { questionId: qId, selectedOption: selected, isCorrect };
    });

    const total = answers.length > 0 ? answers.length : 1;
    const percentage = Math.round((correctCount / total) * 100);
    const hasVerifiedPayment = await userHasVerifiedPayment(numericUserId);

    if (mode === "study" && !hasVerifiedPayment) {
      const totalToday = await getTodayUnpaidQuestionsCount(numericUserId);
      if (totalToday >= 20) {
        return res.json({
          limitReached: true,
          questionsUsedToday: totalToday,
        });
      }
    }

    const attemptId = `att-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const passed = percentage >= 70;

    await db.query(
      "INSERT INTO attempts (id, user_id, score, total_questions, percentage, passed, answers, is_paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        attemptId,
        numericUserId,
        percentage,
        total,
        percentage,
        passed,
        JSON.stringify(evaluatedAnswers),
        hasVerifiedPayment,
      ]
    );

    res.json({
      id: attemptId,
      userId: String(numericUserId),
      score: percentage,
      totalQuestions: total,
      correctAnswers: correctCount,
      percentage,
      passed,
      isPaid: hasVerifiedPayment,
    });
  } catch (error) {
    console.error("[Backend] Error al procesar examen:", error);
    res.status(500).json({ error: "Error al procesar examen." });
  }
});

// Solicitar verificación de pago Bancolombia (vinculado al usuario autenticado)
app.post("/api/v1/payments/verify-bancolombia", paymentLimiter, authenticateUser, async (req, res) => {
  const targetUserId = req.authUser.id;
  const rawAttemptId = typeof req.body.attemptId === "string" ? req.body.attemptId.trim() : "";
  const rawUserPhone = typeof req.body.userPhone === "string" ? req.body.userPhone.trim() : "";
  const rawTxRef = typeof req.body.transactionReference === "string" ? req.body.transactionReference.trim() : "";

  if (!rawTxRef || rawTxRef.length > 100) {
    return res.status(400).json({ error: "El número de comprobante es obligatorio." });
  }

  try {
    let safeAttemptId = null;
    if (rawAttemptId && rawAttemptId !== "att-default") {
      const [attemptRows] = await db.query(
        "SELECT id FROM attempts WHERE id = ? AND user_id = ?",
        [rawAttemptId, targetUserId]
      );
      if (attemptRows.length > 0) {
        safeAttemptId = attemptRows[0].id;
      }
    }

    const [userRows] = await db.query("SELECT phone FROM users WHERE id = ?", [targetUserId]);
    const recordedPhone = rawUserPhone || (userRows[0] ? userRows[0].phone : "");

    const [result] = await db.query(
      "INSERT INTO payments (attempt_id, user_id, transaction_reference, status) VALUES (?, ?, ?, 'pending')",
      [safeAttemptId, targetUserId, rawTxRef]
    );
    const paymentId = result.insertId;

    const approveParams = new URLSearchParams({
      paymentId: String(paymentId),
      attemptId: safeAttemptId || "",
      action: "approve",
      sig: createApprovalSignature(paymentId, safeAttemptId || "", "approve"),
    });
    const rejectParams = new URLSearchParams({
      paymentId: String(paymentId),
      attemptId: safeAttemptId || "",
      action: "reject",
      sig: createApprovalSignature(paymentId, safeAttemptId || "", "reject"),
    });

    const approveUrl = `${PUBLIC_API_URL}/api/v1/payments/approve?${approveParams.toString()}`;
    const rejectUrl = `${PUBLIC_API_URL}/api/v1/payments/approve?${rejectParams.toString()}`;

    const safePhoneHtml = escapeHtml(recordedPhone || "No registrado");
    const safeRefHtml = escapeHtml(rawTxRef);
    const safeAttemptHtml = escapeHtml(safeAttemptId || "Límite de Estudio");
    const safeSubjectRef = rawTxRef.replace(/[\r\n]+/g, " ").slice(0, 60);

    const mailOptions = {
      from: process.env.GMAIL_USER,
      to: process.env.GMAIL_USER,
      subject: `🔔 Nueva Solicitud de Pago Bancolombia - Ref: ${safeSubjectRef}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f6f8; border-radius: 10px;">
          <h2 style="color: #0F2C59;">Solicitud de Pago Simulacro PGN</h2>
          <p>Se ha registrado un nuevo comprobante de transferencia:</p>
          <ul style="background: white; padding: 15px; border-radius: 8px; list-style: none;">
            <li><strong>Teléfono Usuario:</strong> ${safePhoneHtml}</li>
            <li><strong>ID Usuario:</strong> ${escapeHtml(targetUserId)}</li>
            <li><strong>Referencia / Comprobante:</strong> ${safeRefHtml}</li>
            <li><strong>ID de Intento:</strong> ${safeAttemptHtml}</li>
            <li><strong>Fecha:</strong> ${escapeHtml(new Date().toLocaleString())}</li>
          </ul>
          <p style="margin-top: 20px;">Por favor, verifica en tu cuenta de Bancolombia si el dinero ha ingresado antes de aprobar.</p>
          <div style="margin-top: 30px;">
            <a href="${escapeHtml(approveUrl)}" style="background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; margin-right: 15px;">APROBAR PAGO ✅</a>
            <a href="${escapeHtml(rejectUrl)}" style="background-color: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">RECHAZAR ❌</a>
          </div>
        </div>
      `,
    };

    if (process.env.GMAIL_USER && process.env.GMAIL_PASS) {
      await transporter.sendMail(mailOptions);
      console.log("[Backend] Correo de aprobación enviado a administrador");
    } else {
      console.warn("[WARN] GMAIL_USER o GMAIL_PASS no configurados. No se pudo enviar el correo.");
    }

    res.json({
      success: true,
      isPaid: false,
      pending: true,
      message: "Comprobante enviado. Tu pago está pendiente de aprobación por el administrador.",
    });
  } catch (error) {
    if (error && error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "Esta referencia de comprobante ya fue registrada." });
    }
    console.error("[Backend] Error al solicitar verificación de pago:", error);
    res.status(500).json({ error: "Error al registrar solicitud de pago." });
  }
});

// Paso 1 (GET): Mostrar confirmación sin mutar estado (evita ejecución automática por escáneres de correo)
app.get("/api/v1/payments/approve", paymentLimiter, async (req, res) => {
  const paymentId = parseInt(req.query.paymentId, 10);
  const attemptId = typeof req.query.attemptId === "string" ? req.query.attemptId : "";
  const action = req.query.action === "approve" ? "approve" : req.query.action === "reject" ? "reject" : "";
  const sig = typeof req.query.sig === "string" ? req.query.sig : "";

  if (isNaN(paymentId) || !action) {
    return res.status(400).send("Solicitud de aprobación inválida.");
  }

  if (!verifyApprovalSignature(paymentId, attemptId, action, sig)) {
    return res.status(403).send("Firma de aprobación inválida o alterada.");
  }

  try {
    const [paymentRows] = await db.query(
      "SELECT id, user_id, attempt_id, transaction_reference, status FROM payments WHERE id = ?",
      [paymentId]
    );
    if (paymentRows.length === 0) {
      return res.status(404).send("Pago no encontrado.");
    }

    const payment = paymentRows[0];
    if (payment.status !== "pending") {
      return res.send(`
        <html>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background-color: #f8fafc;">
            <h1 style="color: #334155;">Solicitud ya procesada</h1>
            <p style="font-size: 16px; color: #475569;">El pago #${escapeHtml(payment.id)} (Ref: ${escapeHtml(payment.transaction_reference)}) ya tiene estado: <strong>${escapeHtml(payment.status)}</strong>.</p>
          </body>
        </html>
      `);
    }

    const isApprove = action === "approve";
    const buttonBg = isApprove ? "#16a34a" : "#dc2626";
    const buttonLabel = isApprove ? "Confirmar Aprobación ✅" : "Confirmar Rechazo ❌";

    res.send(`
      <html>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background-color: #f8fafc;">
          <div style="max-width: 480px; margin: 0 auto; background: white; padding: 30px; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.08);">
            <h2 style="color: #0f172a;">Confirmar acción de pago</h2>
            <p style="color: #475569;"><strong>Pago ID:</strong> ${escapeHtml(payment.id)}</p>
            <p style="color: #475569;"><strong>Usuario ID:</strong> ${escapeHtml(payment.user_id)}</p>
            <p style="color: #475569;"><strong>Referencia:</strong> ${escapeHtml(payment.transaction_reference)}</p>
            <form method="POST" action="/api/v1/payments/approve" style="margin-top: 24px;">
              <input type="hidden" name="paymentId" value="${escapeHtml(payment.id)}" />
              <input type="hidden" name="attemptId" value="${escapeHtml(attemptId)}" />
              <input type="hidden" name="action" value="${escapeHtml(action)}" />
              <input type="hidden" name="sig" value="${escapeHtml(sig)}" />
              <button type="submit" style="background-color: ${buttonBg}; color: white; border: none; padding: 14px 28px; font-size: 16px; font-weight: bold; border-radius: 8px; cursor: pointer;">
                ${buttonLabel}
              </button>
            </form>
          </div>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("[Backend] Error preparando confirmación de pago:", error);
    res.status(500).send("Error procesando la solicitud.");
  }
});

// Paso 2 (POST): Ejecutar transición atómica pending -> verified/rejected
app.post("/api/v1/payments/approve", paymentLimiter, async (req, res) => {
  const paymentId = parseInt(req.body.paymentId, 10);
  const attemptId = typeof req.body.attemptId === "string" ? req.body.attemptId : "";
  const action = req.body.action === "approve" ? "approve" : req.body.action === "reject" ? "reject" : "";
  const sig = typeof req.body.sig === "string" ? req.body.sig : "";

  if (isNaN(paymentId) || !action) {
    return res.status(400).send("Solicitud de aprobación inválida.");
  }

  if (!verifyApprovalSignature(paymentId, attemptId, action, sig)) {
    return res.status(403).send("Firma de aprobación inválida o alterada.");
  }

  try {
    const [paymentRows] = await db.query(
      "SELECT id, user_id, attempt_id, status FROM payments WHERE id = ?",
      [paymentId]
    );
    if (paymentRows.length === 0) {
      return res.status(404).send("Pago no encontrado.");
    }

    const payment = paymentRows[0];
    if (!payment.user_id) {
      return res.status(400).send("El pago no tiene un usuario válido asociado.");
    }

    const nextStatus = action === "approve" ? "verified" : "rejected";
    const [updateResult] = await db.query(
      "UPDATE payments SET status = ? WHERE id = ? AND status = 'pending'",
      [nextStatus, paymentId]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(409).send(`
        <html>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background-color: #f8fafc;">
            <h1 style="color: #334155;">Este pago ya fue procesado anteriormente</h1>
            <p style="color: #475569;">Estado actual: <strong>${escapeHtml(payment.status)}</strong>.</p>
          </body>
        </html>
      `);
    }

    if (action === "approve") {
      await db.query("UPDATE attempts SET is_paid = true WHERE user_id = ?", [payment.user_id]);

      res.send(`
        <html>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background-color: #f0fdf4;">
            <h1 style="color: #16a34a;">¡Pago Aprobado Exitosamente! ✅</h1>
            <p style="font-size: 18px; color: #374151;">El acceso ilimitado ha sido desbloqueado para el usuario (ID: ${escapeHtml(payment.user_id)}).</p>
            <p style="color: #6b7280; margin-top: 30px;">Ya puedes volver a la aplicación y disfrutar de preguntas ilimitadas.</p>
          </body>
        </html>
      `);
    } else {
      res.send(`
        <html>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background-color: #fef2f2;">
            <h1 style="color: #dc2626;">Pago Rechazado ❌</h1>
            <p style="font-size: 18px; color: #374151;">El comprobante ha sido rechazado. El acceso permanecerá bloqueado.</p>
            <p style="color: #6b7280; margin-top: 30px;">Puedes cerrar esta ventana.</p>
          </body>
        </html>
      `);
    }
  } catch (error) {
    console.error("[Backend] Error procesando aprobación de pago:", error);
    res.status(500).send("Error procesando la solicitud.");
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Simulacro PGN Backend corriendo en puerto ${PORT}`);
});
