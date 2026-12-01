const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3000;

// Configuración de conexión a MySQL
const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
};

let db;

// Inicializar conexión y tablas
async function initDatabase() {
  try {
    db = await mysql.createPool(dbConfig);
    console.log("[Backend] Conectado a MySQL");

    // Crear tablas si no existen
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        phone VARCHAR(20) UNIQUE NOT NULL,
        cargo_nivel VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS questions (
        id VARCHAR(50) PRIMARY KEY,
        enunciado TEXT NOT NULL,
        opciones JSON NOT NULL,
        respuesta_correcta VARCHAR(255) NOT NULL,
        tipo VARCHAR(50),
        nivel_cargo VARCHAR(50),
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
        transaction_reference VARCHAR(100) UNIQUE,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (attempt_id) REFERENCES attempts(id)
      )
    `);

    console.log("[Backend] Tablas verificadas/creadas correctamente");
  } catch (error) {
    console.error("[Backend] Error inicializando base de datos:", error);
  }
}

initDatabase();

// Endpoint de salud actualizado
app.get("/api/v1/health", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT COUNT(*) as count FROM questions");
    res.json({
      status: "ok",
      app: "Simulacro PGN Backend",
      totalQuestionsInDatabase: rows[0].count,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({ error: "Database error", details: error.message });
  }
});

const fs = require("fs");
const path = require("path");

// ... (rest of imports remains the same)

// Inicializar conexión y tablas
async function initDatabase() {
  try {
    db = await mysql.createPool(dbConfig);
    console.log("[Backend] Conectado a MySQL");

    // Crear tablas
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        phone VARCHAR(20) UNIQUE NOT NULL,
        cargo_nivel VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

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

    // ... (tables attempts and payments remain same)

    // Cargar preguntas desde JSON si la tabla está vacía
    const [existingQuestions] = await db.query("SELECT COUNT(*) as count FROM questions");
    if (existingQuestions[0].count === 0) {
      const seedData = JSON.parse(fs.readFileSync(path.join(__dirname, "questions-seed.json"), "utf8"));
      for (const q of seedData) {
        await db.query(
          "INSERT INTO questions (id, enunciado, opciones, respuesta_correcta, tipo, nivel_cargo, ejes_tematicos, retroalimentacion_normativa, vigencia_normativa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [q.id, q.enunciado, JSON.stringify(q.opciones), q.respuesta_correcta, q.type || 'conocimientos', JSON.stringify(q.nivel_cargo), JSON.stringify(q.ejes_tematicos), q.retroalimentacion_normativa, q.vigencia_normativa]
        );
      }
      console.log(`[Backend] Se cargaron ${seedData.length} preguntas desde questions-seed.json a MySQL`);
    }

    console.log("[Backend] Tablas verificadas/creadas y datos semilla cargados");
  } catch (error) {
    console.error("[Backend] Error inicializando base de datos:", error);
  }
}

// ... (initDatabase call)

// Actualizar endpoint de preguntas para consultar MySQL
app.get("/api/v1/questions", async (req, res) => {
  const { type, limit, cargo, eje } = req.query;
  let query = "SELECT * FROM questions WHERE 1=1";
  const params = [];

  // Lógica de filtrado mejorada para equilibrar ejes temáticos
  if (type === "comportamentales") {
    query += " AND (tipo = 'comportamentales' OR JSON_CONTAINS(ejes_tematicos, '\"comportamental\"'))";
  } else if (type === "conocimientos") {
    // Excluir explícitamente comportamentales para dar más peso a conocimientos
    query += " AND tipo != 'comportamentales' AND NOT JSON_CONTAINS(ejes_tematicos, '\"comportamental\"')";
  }

  if (cargo) {
    query += " AND JSON_CONTAINS(nivel_cargo, ?)";
    params.push(JSON.stringify(cargo));
  }

  if (eje) {
    query += " AND JSON_CONTAINS(ejes_tematicos, ?)";
    params.push(JSON.stringify(eje));
  }

  query += " ORDER BY RAND()";

  let finalLimit = parseInt(limit, 10);
  if (isNaN(finalLimit)) {
    finalLimit = type === "conocimientos" ? 100 : (type === "comportamentales" ? 60 : 500);
  }
  query += " LIMIT ?";
  params.push(finalLimit);

  try {
    const [questions] = await db.query(query, params);

    // Parsear JSON fields que vienen como string
    const parsedQuestions = questions.map(q => ({
        ...q,
        opciones: typeof q.opciones === 'string' ? JSON.parse(q.opciones) : q.opciones,
        nivel_cargo: typeof q.nivel_cargo === 'string' ? JSON.parse(q.nivel_cargo) : q.nivel_cargo,
        ejes_tematicos: typeof q.ejes_tematicos === 'string' ? JSON.parse(q.ejes_tematicos) : q.ejes_tematicos
    }));

    res.json({
      totalAvailable: parsedQuestions.length,
      selectedCount: parsedQuestions.length,
      tipoPrueba: type || "general",
      questions: parsedQuestions,
    });
  } catch (error) {
    res.status(500).json({ error: "Error consultando preguntas", details: error.message });
  }
});

// Agregar o actualizar pregunta (Administración)
app.post("/api/v1/questions", async (req, res) => {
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
        q.id, q.enunciado, JSON.stringify(q.opciones), q.respuesta_correcta,
        q.type || 'conocimientos', JSON.stringify(q.nivel_cargo),
        JSON.stringify(q.ejes_tematicos), q.retroalimentacion_normativa, q.vigencia_normativa
      ]
    );

    res.json({ success: true, message: "Pregunta guardada exitosamente en MySQL" });
  } catch (error) {
    res.status(500).json({ error: "Error al guardar pregunta", details: error.message });
  }
});

// Endpoint: Registrar usuario
app.post("/api/v1/users/register", async (req, res) => {
  const { phone, cargo_nivel } = req.body;
  if (!phone) {
    return res.status(400).json({ error: "El número de teléfono es obligatorio." });
  }

  try {
    // Intentar insertar o actualizar si ya existe
    await db.query(
      "INSERT INTO users (phone, cargo_nivel) VALUES (?, ?) ON DUPLICATE KEY UPDATE cargo_nivel = ?",
      [phone, cargo_nivel, cargo_nivel]
    );

    // Obtener el usuario registrado
    const [rows] = await db.query("SELECT * FROM users WHERE phone = ?", [phone]);
    res.json({ success: true, user: rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al registrar usuario", details: error.message });
  }
});

// Endpoint: Verificar límite de estudio (20 preguntas cada 24 horas)
app.get("/api/v1/study-limit", async (req, res) => {
  const { userId } = req.query;

  if (!userId) {
    return res.status(400).json({ error: "ID de usuario requerido" });
  }

  try {
    const numericUserId = parseInt(userId);
    if (isNaN(numericUserId)) {
      return res.status(400).json({ error: "ID de usuario inválido" });
    }

    const now = new Date();
    const date24hAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [rows] = await db.query(
      "SELECT SUM(total_questions) as total FROM attempts WHERE user_id = ? AND created_at >= ? AND is_paid = FALSE",
      [numericUserId, date24hAgo]
    );

    const total24h = rows[0].total || 0;
    const limitReached = total24h >= 20;

    res.json({
      userId: numericUserId,
      totalQuestions24h: total24h,
      limitReached,
      limit: 20,
      canAttemptMore: !limitReached
    });
  } catch (error) {
    console.error("[DEBUG] Error verificando límite de estudio:", error);
    res.status(500).json({ error: "Error verificando límite", details: error.message });
  }
});

// Endpoint: Enviar examen y calificar (Actualizado para MySQL)
app.post("/api/v1/exams/submit", async (req, res) => {
  console.log("[DEBUG] Recibida solicitud submit. Body:", JSON.stringify(req.body));
  const { answers, userId, mode } = req.body;

  try {
    // 1. Obtener todas las preguntas necesarias para calcular el resultado
    const [questionsFromDb] = await db.query("SELECT * FROM questions");

    let correctCount = 0;
    const evaluatedAnswers = (answers || []).map((ans) => {
      const q = questionsFromDb.find((item) => item.id == ans.questionId);
      const isCorrect = q ? q.respuesta_correcta == ans.selectedOption : false;
      if (isCorrect) correctCount++;
      return { questionId: ans.questionId, selectedOption: ans.selectedOption, isCorrect };
    });

    const total = answers && answers.length > 0 ? answers.length : 1;
    const percentage = Math.round((correctCount / total) * 100);

    // Lógica para Modo Estudio: Contar preguntas hechas hoy ANTES de guardar
    if (mode === 'study') {
      const numericUserId = parseInt(userId);
      if (isNaN(numericUserId)) {
        console.error(`[DEBUG] userId inválido recibido: ${userId}`);
        return res.status(400).json({ error: "ID de usuario inválido" });
      }

      const today = new Date().toISOString().split('T')[0];
      const [rows] = await db.query(
        "SELECT SUM(total_questions) as total FROM attempts WHERE user_id = ? AND DATE(created_at) = ? AND is_paid = FALSE",
        [numericUserId, today]
      );
      const totalToday = rows[0].total || 0;

      console.log(`[DEBUG] Modo Estudio. Usuario: ${numericUserId}, Fecha: ${today}, Total preguntas hoy: ${totalToday}`);

      if (totalToday >= 20) {
        console.log(`[DEBUG] Límite alcanzado para usuario ${numericUserId}. Bloqueando.`);
        return res.json({
          limitReached: true,
          questionsUsedToday: totalToday
        });
      }
    }

    const attemptId = "att-" + Date.now();

    // Guardar intento
    await db.query(
      "INSERT INTO attempts (id, user_id, score, total_questions, percentage, passed, answers, is_paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [attemptId, userId, percentage, total, percentage, percentage >= 70, JSON.stringify(evaluatedAnswers), false]
    );

    res.json({ id: attemptId, score: percentage, percentage, isPaid: false });
  } catch (error) {
    res.status(500).json({ error: "Error al procesar examen", details: error.message });
  }
});

// Endpoint: Verificar pago Bancolombia (Actualizado para MySQL)
app.post("/api/v1/payments/verify-bancolombia", async (req, res) => {
  const { attemptId, userPhone, transactionReference } = req.body;

  try {
    console.log("[DEBUG] Verificando pago. attemptId:", attemptId, "ref:", transactionReference);

    if (attemptId && attemptId !== 'att-default') {
      // 1. Marcar intento como pagado si existe
      await db.query("UPDATE attempts SET is_paid = true WHERE id = ?", [attemptId]);

      // 2. Registrar pago
      await db.query(
        "INSERT INTO payments (attempt_id, transaction_reference, status) VALUES (?, ?, 'verified') ON DUPLICATE KEY UPDATE status='verified'",
        [attemptId, transactionReference]
      );
    } else {
      // Si viene de límite alcanzado sin attemptId, marcar los intentos recientes del usuario 1 como pagados
      await db.query("UPDATE attempts SET is_paid = true WHERE user_id = 1 AND is_paid = FALSE");
      await db.query(
        "INSERT INTO payments (attempt_id, transaction_reference, status) VALUES (NULL, ?, 'verified')",
        [transactionReference]
      );
    }

    res.json({
      success: true,
      isPaid: true,
      message: "Pago verificado exitosamente y resultados desbloqueados.",
    });
  } catch (error) {
    console.error("[DEBUG] Error al verificar pago:", error);
    res.status(500).json({ error: "Error al verificar pago", details: error.message });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Simulacro PGN Backend AHORA CON DEPURACIÓN, corriendo en puerto ${PORT}`);
});
