const express = require('express');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3000;

console.log("[Backend Minimal] Iniciando servidor Express...");

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', message: 'Servidor funcionando correctamente' });
});

app.get('/api/v1/questions', (req, res) => {
  res.json([
    {
      id: "PGN-001",
      ejes_tematicos: ["constitucional"],
      nivel_cargo: ["profesional"],
      enunciado: "Pregunta de prueba desde Easypanel",
      opciones: { A: "Opción A", B: "Opción B", C: "Opción C", D: "Opción D" },
      respuesta_correcta: "B",
      retroalimentacion_normativa: "Retroalimentación de prueba.",
      vigencia_normativa: "2026-11-30"
    }
  ]);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Backend Minimal] Escuchando en el puerto ${PORT}`);
});
