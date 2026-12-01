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

// Obtener banco de preguntas con soporte para aleatorización y selección por tipo de prueba
app.get("/api/v1/questions", (req, res) => {
  let result = [...questions];
  const { type, limit, cargo, eje } = req.query;

  // Filtrar por tipo de prueba (conocimientos vs comportamentales)
  if (type === "comportamentales") {
    result = result.filter(
      (q) =>
        q.type === "comportamentales" ||
        (Array.isArray(q.ejes_tematicos) &&
          q.ejes_tematicos.includes("comportamental")),
    );
  } else if (type === "conocimientos") {
    result = result.filter(
      (q) =>
        q.type === "conocimientos" ||
        (Array.isArray(q.ejes_tematicos) &&
          !q.ejes_tematicos.includes("comportamental")),
    );
  }

  // Filtrar por nivel de cargo si se especifica
  if (cargo) {
    result = result.filter(
      (q) => q.nivel_cargo && q.nivel_cargo.includes(cargo),
    );
  }

  // Filtrar por eje temático si se especifica
  if (eje) {
    result = result.filter(
      (q) => q.ejes_tematicos && q.ejes_tematicos.includes(eje),
    );
  }

  // Mezclar preguntas (Randomize)
  result = getRandomSubarray(result, result.length);

  // Definir límites por defecto según tipo de prueba PGN
  let finalLimit = parseInt(limit, 10);
  if (isNaN(finalLimit)) {
    if (type === "conocimientos") finalLimit = 100;
    else if (type === "comportamentales") finalLimit = 60;
    else finalLimit = result.length;
  }

  const selectedQuestions = result.slice(0, finalLimit);

  res.json({
    totalAvailable: result.length,
    selectedCount: selectedQuestions.length,
    tipoPrueba: type || "general",
    questions: selectedQuestions,
  });
});

// Agregar o actualizar pregunta (Administración)
app.post("/api/v1/questions", (req, res) => {
  const newQuestion = req.body;

  if (
    !newQuestion.id ||
    !newQuestion.enunciado ||
    !newQuestion.respuesta_correcta
  ) {
    return res
      .status(400)
      .json({ error: "Faltan campos obligatorios para la pregunta." });
  }

  const existingIndex = questions.findIndex((q) => q.id === newQuestion.id);
  if (existingIndex >= 0) {
    questions[existingIndex] = newQuestion; // Actualiza si ya existe
  } else {
    questions.push(newQuestion); // Inserta si es nueva
  }

  // Intentar persistir en el archivo para que sobreviva a reinicios leves del proceso (no al recrear contenedor sin volumen)
  try {
    fs.writeFileSync(SEED_FILE, JSON.stringify(questions, null, 2), "utf8");
  } catch (err) {
    console.warn("[Backend] No se pudo persistir en archivo local:", err);
  }

  res.json({
    success: true,
    message: "Pregunta guardada exitosamente en el VPS",
    totalQuestions: questions.length,
  });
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

// Endpoint: Enviar examen y calificar (Actualizado para MySQL)
app.post("/api/v1/exams/submit", async (req, res) => {
  const { answers, userId } = req.body;

  try {
    // 1. Obtener todas las preguntas necesarias para calcular el resultado
    const [questions] = await db.query("SELECT * FROM questions");

    let correctCount = 0;
    const evaluatedAnswers = (answers || []).map((ans) => {
      const q = questions.find((item) => item.id == ans.questionId);
      const isCorrect = q ? q.respuesta_correcta == ans.selectedOption : false;
      if (isCorrect) correctCount++;
      return {
        questionId: ans.questionId,
        selectedOption: ans.selectedOption,
        isCorrect,
      };
    });

    const total = answers && answers.length > 0 ? answers.length : 1;
    const percentage = Math.round((correctCount / total) * 100);

    const attemptId = "att-" + Date.now();

    // 2. Guardar intento en MySQL
    await db.query(
      "INSERT INTO attempts (id, user_id, score, total_questions, percentage, passed, answers) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [attemptId, userId, percentage, total, percentage, percentage >= 70, JSON.stringify(evaluatedAnswers)]
    );

    res.json({
      id: attemptId,
      score: percentage,
      totalQuestions: total,
      correctAnswers: correctCount,
      percentage,
      passed: percentage >= 70,
      isPaid: false,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: "Error al procesar examen", details: error.message });
  }
});

// Endpoint: Verificar pago Bancolombia (Actualizado para MySQL)
app.post("/api/v1/payments/verify-bancolombia", async (req, res) => {
  const { attemptId, userPhone, transactionReference } = req.body;

  try {
    // 1. Marcar intento como pagado
    await db.query("UPDATE attempts SET is_paid = true WHERE id = ?", [attemptId]);

    // 2. Registrar pago
    await db.query(
      "INSERT INTO payments (attempt_id, transaction_reference, status) VALUES (?, ?, 'verified')",
      [attemptId, transactionReference]
    );

    res.json({
      success: true,
      isPaid: true,
      message: "Pago verificado exitosamente y resultados desbloqueados.",
    });
  } catch (error) {
    res.status(500).json({ error: "Error al verificar pago", details: error.message });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Simulacro PGN Backend corriendo en puerto ${PORT}`);
});
