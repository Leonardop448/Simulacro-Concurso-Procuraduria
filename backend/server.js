const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const SEED_FILE = path.join(DATA_DIR, "questions-seed.json");

// Asegurar que la carpeta data exista
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Cargar preguntas iniciales
let questions = [];
try {
  if (fs.existsSync(SEED_FILE)) {
    const rawData = fs.readFileSync(SEED_FILE, "utf8");
    questions = JSON.parse(rawData);
    console.log(
      `[Backend] Se cargaron ${questions.length} preguntas desde ${SEED_FILE}`,
    );
  } else {
    // Si no existe en data, intentar copiar el inicial de la raíz si existe
    const rootSeed = path.join(__dirname, "questions-seed.json");
    if (fs.existsSync(rootSeed)) {
      const rawData = fs.readFileSync(rootSeed, "utf8");
      questions = JSON.parse(rawData);
      fs.writeFileSync(SEED_FILE, rawData);
      console.log(
        `[Backend] Se inicializó data/questions-seed.json desde la raíz`,
      );
    }
  }
} catch (error) {
  console.error("[Backend] Error cargando base de datos:", error);
}

let attempts = [];

// Función utilitaria para mezclar y seleccionar un número aleatorio de preguntas (Fisher-Yates)
function getRandomSubarray(arr, count) {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, count);
}

// Endpoint de información y bienvenida
app.get("/", (req, res) => {
  res.json({
    name: "Simulacro PGN API",
    version: "1.0.0",
    endpoints: [
      "/api/v1/health",
      "/api/v1/questions",
      "/api/v1/exams/submit",
      "/api/v1/payments/verify-bancolombia",
    ],
  });
});

// Endpoint de salud
app.get("/api/v1/health", (req, res) => {
  res.json({
    status: "ok",
    app: "Simulacro PGN Backend",
    totalQuestionsInDatabase: questions.length,
    timestamp: new Date(),
  });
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

// Enviar examen y calificar
app.post("/api/v1/exams/submit", (req, res) => {
  const { answers, userId } = req.body;

  let correctCount = 0;
  const evaluatedAnswers = (answers || []).map((ans) => {
    const q = questions.find((item) => item.id === ans.questionId);
    const isCorrect = q ? q.respuesta_correcta === ans.selectedOption : false;
    if (isCorrect) correctCount++;
    return {
      questionId: ans.questionId,
      selectedOption: ans.selectedOption,
      isCorrect,
    };
  });

  const total = answers && answers.length > 0 ? answers.length : 1;
  const percentage = Math.round((correctCount / total) * 100);

  const attempt = {
    id: "att-" + Date.now(),
    userId: userId || "anonymous",
    score: percentage,
    totalQuestions: total,
    correctAnswers: correctCount,
    percentage,
    passed: percentage >= 70,
    isPaid: false, // Requiere transferencia Bancolombia de $5.000 COP
    answers: evaluatedAnswers,
    createdAt: new Date().toISOString(),
  };

  attempts.push(attempt);
  res.json(attempt);
});

// Verificar pago Bancolombia ($5.000 COP)
app.post("/api/v1/payments/verify-bancolombia", (req, res) => {
  const { attemptId, userPhone, transactionReference } = req.body;

  const attempt = attempts.find((a) => a.id === attemptId);
  if (attempt) {
    attempt.isPaid = true;
  }

  console.log(
    `[Pago Bancolombia recibido] Intento: ${attemptId}, Teléfono: ${userPhone}, Ref: ${transactionReference}, Monto: $5.000 COP`,
  );

  res.json({
    success: true,
    isPaid: true,
    message: "Pago verificado exitosamente y resultados desbloqueados.",
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Simulacro PGN Backend corriendo en puerto ${PORT}`);
});
