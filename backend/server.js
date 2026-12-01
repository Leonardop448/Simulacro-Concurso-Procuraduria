const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
const nodemailer = require("nodemailer");
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());

// Configurar transportador de Nodemailer con Gmail
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS,
  },
});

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
        user_id INT,
        transaction_reference VARCHAR(100) UNIQUE,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (attempt_id) REFERENCES attempts(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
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

    const today = new Date().toISOString().split('T')[0];

    // Verificar si el usuario tiene algún pago verificado en general
    const [paidRows] = await db.query(
      "SELECT COUNT(*) as paidCount FROM payments p JOIN attempts a ON p.attempt_id = a.id WHERE a.user_id = ? AND p.status = 'verified'",
      [numericUserId]
    );

    const hasVerifiedPayment = paidRows[0].paidCount > 0;

    if (hasVerifiedPayment) {
      return res.json({
        userId: numericUserId,
        totalQuestions24h: 0,
        limitReached: false,
        limit: 20,
        canAttemptMore: true,
        isPaid: true
      });
    }

    // Si no tiene pago verificado global, contar preguntas de hoy no pagadas
    const [rows] = await db.query(
      "SELECT SUM(total_questions) as total FROM attempts WHERE user_id = ? AND DATE(created_at) = ? AND is_paid = FALSE",
      [numericUserId, today]
    );

    const totalToday = rows[0].total || 0;
    const limitReached = totalToday >= 20;

    res.json({
      userId: numericUserId,
      totalQuestions24h: totalToday,
      limitReached,
      limit: 20,
      canAttemptMore: !limitReached,
      isPaid: false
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

// Endpoint: Solicitar verificación de pago Bancolombia (Envía correo al admin con botones de aprobación)
app.post("/api/v1/payments/verify-bancolombia", async (req, res) => {
  const { attemptId, userPhone, transactionReference } = req.body;

  try {
    console.log("[DEBUG] Solicitud de pago recibida. attemptId:", attemptId, "ref:", transactionReference, "phone:", userPhone);

    // 1. Asegurar que el usuario existe en la tabla users y obtener su ID por su teléfono
    let targetUserId = 1;
    if (userPhone) {
      const [userRows] = await db.query("SELECT id FROM users WHERE phone = ?", [userPhone]);
      if (userRows.length > 0) {
        targetUserId = userRows[0].id;
      } else {
        const [newUser] = await db.query("INSERT INTO users (phone) VALUES (?)", [userPhone]);
        targetUserId = newUser.insertId;
      }
    }

    // 2. Registrar pago como PENDIENTE asociado al intento y al usuario correcto
    let paymentId;
    const [result] = await db.query(
      "INSERT INTO payments (attempt_id, user_id, transaction_reference, status) VALUES (?, ?, ?, 'pending')",
      [attemptId && attemptId !== 'att-default' ? attemptId : null, targetUserId, transactionReference]
    );
    paymentId = result.insertId;

    // 2. Obtener URL base del servidor actual o usar la pública
    const protocol = req.protocol;
    const host = req.get('host');
    const baseUrl = `${protocol}://${host}`;

    // 3. Enviar correo al administrador (GMAIL_USER) con botones de Aprobar / Rechazar
    const approveUrl = `${baseUrl}/api/v1/payments/approve?paymentId=${paymentId}&attemptId=${attemptId || ''}&action=approve`;
    const rejectUrl = `${baseUrl}/api/v1/payments/approve?paymentId=${paymentId}&attemptId=${attemptId || ''}&action=reject`;

    const mailOptions = {
      from: process.env.GMAIL_USER,
      to: process.env.GMAIL_USER,
      subject: `🔔 Nueva Solicitud de Pago Bancolombia - Ref: ${transactionReference}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f6f8; border-radius: 10px;">
          <h2 style="color: #0F2C59;">Solicitud de Pago Simulacro PGN</h2>
          <p>Se ha registrado un nuevo comprobante de transferencia:</p>
          <ul style="background: white; padding: 15px; border-radius: 8px; list-style: none;">
            <li><strong>Teléfono Usuario:</strong> ${userPhone || 'No registrado'}</li>
            <li><strong>Referencia / Comprobante:</strong> ${transactionReference}</li>
            <li><strong>ID de Intento:</strong> ${attemptId || 'Límite de Estudio'}</li>
            <li><strong>Fecha:</strong> ${new Date().toLocaleString()}</li>
          </ul>
          <p style="margin-top: 20px;">Por favor, verifica en tu cuenta de Bancolombia si el dinero ha ingresado antes de aprobar.</p>
          <div style="margin-top: 30px;">
            <a href="${approveUrl}" style="background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; margin-right: 15px;">APROBAR PAGO ✅</a>
            <a href="${rejectUrl}" style="background-color: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">RECHAZAR ❌</a>
          </div>
        </div>
      `,
    };

    if (process.env.GMAIL_USER && process.env.GMAIL_PASS) {
      await transporter.sendMail(mailOptions);
      console.log("[DEBUG] Correo de aprobación enviado exitosamente a Leonardop448@hotmail.com");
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
    console.error("[DEBUG] Error al solicitar verificación de pago:", error);
    res.status(500).json({ error: "Error al registrar solicitud de pago", details: error.message });
  }
});

// Endpoint: Aprobar o Rechazar Pago (Vía enlace de correo)
app.get("/api/v1/payments/approve", async (req, res) => {
  const { paymentId, attemptId, action } = req.query;

  try {
    // 1. Obtener el pago y el user_id asociado
    const [paymentRows] = await db.query("SELECT user_id, attempt_id FROM payments WHERE id = ?", [paymentId]);
    const payment = paymentRows[0] || {};
    const userId = payment.user_id;

    if (action === 'approve') {
      // Marcar pago como aprobado
      await db.query("UPDATE payments SET status = 'verified' WHERE id = ?", [paymentId]);

      // Desbloquear acceso ilimitado estricto para ESTE user_id específico
      if (userId) {
        await db.query("UPDATE attempts SET is_paid = true WHERE user_id = ?", [userId]);
      } else if (attemptId && attemptId !== 'att-default' && attemptId !== '') {
        await db.query("UPDATE attempts SET is_paid = true WHERE id = ? OR user_id IN (SELECT user_id FROM attempts WHERE id = ?)", [attemptId, attemptId]);
      } else {
        await db.query("UPDATE attempts SET is_paid = true WHERE user_id = 1");
      }

      res.send(`
        <html>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background-color: #f0fdf4;">
            <h1 style="color: #16a34a;">¡Pago Aprobado Exitosamente! ✅</h1>
            <p style="font-size: 18px; color: #374151;">El acceso ilimitado ha sido desbloqueado de forma permanente para el usuario (ID: ${userId || 1}).</p>
            <p style="color: #6b7280; margin-top: 30px;">Ya puedes volver a la aplicación y disfrutar de preguntas ilimitadas.</p>
          </body>
        </html>
      `);
    } else {
      // Marcar pago como rechazado
      await db.query("UPDATE payments SET status = 'rejected' WHERE id = ?", [paymentId]);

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
    console.error("[DEBUG] Error procesando aprobación de pago:", error);
    res.status(500).send("Error procesando la solicitud.");
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Simulacro PGN Backend AHORA CON DEPURACIÓN, corriendo en puerto ${PORT}`);
});
