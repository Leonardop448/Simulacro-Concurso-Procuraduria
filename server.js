const express = require('express');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3000;

// DEBUG: Log de inicio del archivo
console.log("[DEBUG] server.js loaded");

// DEBUG: Log de puerto
console.log("[DEBUG] Port configured as:", PORT);

// Manejo de errores no capturados
process.on('uncaughtException', (error) => {
  console.error("[ERROR CRÍTICO] Excepción no capturada:", error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error("[ERROR] Promesa rechazada:", reason);
  process.exit(1);
});

// Log de inicio del servidor
console.log("[Backend Minimal] Iniciando servidor Express...");

// Endpoint de salud para verificar que el servidor está vivo
app.get('/api/v1/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Servidor funcionando correctamente',
    timestamp: new Date().toISOString()
  });
});

// Endpoint de prueba para preguntas
app.get('/api/v1/questions', (req, res) => {
  res.json([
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
  ]);
});

// Iniciar servidor en todas las interfaces de red
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Backend Minimal] Escuchando en el puerto ${PORT}`);
  console.log("[Backend Minimal] Accede a /api/v1/health para verificar estado");
  console.log("[DEBUG] Server is listening on 0.0.0.0:" + PORT);
});

// Manejo de errores en rutas
app.use((err, req, res, next) => {
  console.error("[ERROR RUTA] " + err.stack);
  res.status(500).json({ error: 'Error interno del servidor' });
});