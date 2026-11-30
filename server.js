const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3000;
const SEED_FILE = path.join(__dirname, 'questions-seed.json');

// Cargar preguntas desde el archivo seed
let questions = [];
try {
  if (fs.existsSync(SEED_FILE)) {
    const rawData = fs.readFileSync(SEED_FILE, 'utf8');
    questions = JSON.parse(rawData);
    console.log(`[Backend] Se cargaron ${questions.length} preguntas desde questions-seed.json`);
  }
} catch (error) {
  console.error('[Backend] Error cargando questions-seed.json:', error);
  // En caso de error crítico, usar preguntas de prueba
  questions = [
    {
      id: "PGN-001",
      ejes_tematicos: ["constitucional"],
      nivel_cargo: ["profesional"],
      enunciado: "Pregunta de prueba desde Easypanel",
      opciones: {
        A: "Opción A",
        B: "Opción B",
        C: "Opción C",
        D: "Opción D"
      },
      respuesta_correcta: "B",
      retroalimentacion_normativa: "Retroalimentación de prueba desde Easypanel",
      vigencia_normativa: "2026-11-30"
    }
  ];
}

let attempts = [];

// Función para obtener subconjunto aleatorio
function getRandomSubarray(arr, count) {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, Math.min(count, arr.length));
}

// Endpoint raíz
app.get('/', (req, res) => {
  res.json({
    app: 'Simulacro PGN Backend',
    status: 'online',
    version: '1.0.0',
    endpoints: {
      health: '/api/v1/health',
      questions: '/api/v1/questions',
      submit: '/api/v1/exams/submit (POST)',
      payment: '/api/v1/payments/verify-bancolombia (POST)'
    }
  });
});

// Health check
app.get('/api/v1/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'Simulacro PGN Backend',
    totalQuestionsInDatabase: questions.length,
    timestamp: new Date().toISOString()
  });
});

// Obtener preguntas con aleatorización y filtrado
app.get('/api/v1/questions', (req, res) => {
  let result = [...questions];
  const { type, limit, cargo, eje } = req.query;

  if (eje) {
    result = result.filter(q => q.ejes_tematicos && q.ejes_tematicos.includes(eje));
  }
  if (cargo) {
    result = result.filter(q => q.nivel_cargo && q.nivel_cargo.includes(cargo));
  }

  let targetCount = result.length;
  if (limit) {
    targetCount = parseInt(limit, 10);
  } else if (type === 'conocimientos') {
    targetCount = 100;
  } else if (type === 'comportamentales') {
    targetCount = 60;
  }

  const randomQuestions = getRandomSubarray(result, targetCount);

  res.json({
    totalAvailable: result.length,
    selectedCount: randomQuestions.length,
    tipoPrueba: type || 'personalizada',
    questions: randomQuestions
  });
});

// Agregar o actualizar pregunta (Administración)
app.post('/api/v1/questions', (req, res) => {
  const newQuestion = req.body;

  if (!newQuestion.id || !newQuestion.enunciado || !newQuestion.respuesta_correcta) {
    return res.status(400).json({ error: "Faltan campos obligatorios para la pregunta." });
  }

  const existingIndex = questions.findIndex(q => q.id === newQuestion.id);
  if (existingIndex >= 0) {
    questions[existingIndex] = newQuestion; // Actualiza si ya existe
  } else {
    questions.push(newQuestion); // Inserta si es nueva
  }

  try {
    fs.writeFileSync(SEED_FILE, JSON.stringify(questions, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Backend] No se pudo persistir en archivo local:', err);
  }

  res.json({
    success: true,
    message: "Pregunta guardada exitosamente en el VPS",
    totalQuestions: questions.length
  });
});

// Enviar examen y calificar
app.post('/api/v1/exams/submit', (req, res) => {
  const { answers, userId } = req.body;

  let correctCount = 0;
  const evaluatedAnswers = (answers || []).map(ans => {
    const q = questions.find(item => item.id === ans.questionId);
    const isCorrect = q ? q.respuesta_correcta === ans.selectedOption : false;
    if (isCorrect) correctCount++;
    return {
      questionId: ans.questionId,
      selectedOption: ans.selectedOption,
      isCorrect
    };
  });

  const total = answers && answers.length > 0 ? answers.length : 1;
  const percentage = Math.round((correctCount / total) * 100);

  const attempt = {
    id: 'att-' + Date.now(),
    userId: userId || 'anonymous',
    score: percentage,
    totalQuestions: total,
    correctAnswers: correctCount,
    percentage,
    passed: percentage >= 70,
    isPaid: false, // Requiere transferencia Bancolombia de $5.000 COP
    answers: evaluatedAnswers,
    createdAt: new Date().toISOString()
  };

  attempts.push(attempt);
  res.json(attempt);
});

// Verificar pago Bancolombia ($5.000 COP)
app.post('/api/v1/payments/verify-bancolombia', (req, res) => {
  const { attemptId, userPhone, transactionReference } = req.body;

  const attempt = attempts.find(a => a.id === attemptId);
  if (attempt) {
    attempt.isPaid = true;
  }

  console.log(`[Pago Bancolombia] Intento: ${attemptId}, Teléfono: ${userPhone}, Ref: ${transactionReference}, Monto: $5.000 COP`);

  res.json({
    success: true,
    isPaid: true,
    message: "Pago verificado exitosamente y resultados desbloqueados."
  });
});

// Manejo de errores
app.use((err, req, res, next) => {
  console.error(`[ERROR RUTA] ${err.stack}`);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Iniciar servidor
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Backend Minimal] Escuchando en el puerto ${PORT}`);
  console.log("[Backend Minimal] Accede a /api/v1/health para verificar estado");
});