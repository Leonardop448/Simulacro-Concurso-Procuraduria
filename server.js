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