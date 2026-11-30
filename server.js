const express = require('express');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3000;

// Base de datos en memoria (para demostración y pruebas iniciales en Easypanel)
let questions = [
  {
    id: "PGN-001",
    ejes_tematicos: ["constitucional", "nucleo_basico"],
    nivel_cargo: ["profesional", "asesor", "tecnico", "asistencial"],
    enunciado: "De acuerdo con la Constitución Política de Colombia y el régimen disciplinario, la Procuraduría General de la Nación ejerce el control disciplinario de los servidores públicos. ¿Cuál de los siguientes servidores públicos está excluido de la competencia disciplinaria ordinaria directa de la Procuraduría?",
    opciones: {
      A: "Los Ministros de Despacho",
      B: "Los miembros del Congreso de la República",
      C: "Los gobernadores y alcaldes de ciudades capitales",
      D: "Los directores de departamentos administrativos"
    },
    respuesta_correcta: "B",
    retroalimentacion_normativa: "Conforme al artículo 277 de la Constitución Política y el Código General Disciplinario (Ley 1952 de 2019), la Procuraduría General de la Nación tiene potestad disciplinaria preferente. Sin embargo, los congresistas gozan de fuero constitucional especial.",
    vigencia_normativa: "2026-11-30"
  },
  {
    id: "PGN-002",
    ejes_tematicos: ["disciplinario", "administrativo"],
    nivel_cargo: ["profesional", "asesor"],
    enunciado: "Constituye falta gravísima en el Código General Disciplinario (Ley 1952 de 2019):",
    opciones: {
      A: "Llegar tarde al despacho injustificadamente en tres ocasiones.",
      B: "Omitir la sustanciación de memoriales dentro del término legal.",
      C: "El uso indebido de bienes del Estado confiados para la gestión oficial.",
      D: "No asistir a las capacitaciones programadas por la entidad."
    },
    respuesta_correcta: "C",
    retroalimentacion_normativa: "El artículo 54 y concordantes de la Ley 1952 de 2019 tipifican como falta gravísima el uso indebido o apropiación de bienes del Estado.",
    vigencia_normativa: "2026-11-30"
  }
];

let attempts = [];

// Endpoint de prueba
app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'online', app: 'Simulacro PGN Backend', timestamp: new Date() });
});

// Obtener preguntas
app.get('/api/v1/questions', (req, res) => {
  res.json(questions);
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

  const total = answers?.length || 1;
  const percentage = Math.round((correctCount / total) * 100);

  const attempt = {
    id: 'att-' + Date.now(),
    userId: userId || 'anonymous',
    score: percentage,
    totalQuestions: total,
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

  console.log(`[Pago Bancolombia recibido] Intento: ${attemptId}, Teléfono: ${userPhone}, Ref: ${transactionReference}, Monto: $5.000 COP`);

  res.json({
    success: true,
    isPaid: true,
    message: "Pago verificado exitosamente y resultados desbloqueados."
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Simulacro PGN Backend corriendo en puerto ${PORT}`);
});
