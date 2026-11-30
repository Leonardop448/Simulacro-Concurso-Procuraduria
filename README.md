# Simulacro PGN — Backend & API (Easypanel)

API backend desarrollada en Node.js y Express para soportar la aplicación móvil **Simulacro PGN** (Preparación Concursos de Méritos de la Procuraduría General de la Nación).

## 🚀 Características del Backend
- **Banco de Preguntas:** Suministra preguntas especializadas por ejes temáticos y niveles de cargo.
- **Calificación Automatizada:** Evalúa las respuestas del usuario y calcula puntajes y porcentajes.
- **Gestión de Pagos Bancolombia ($5.000 COP):** Endpoint para recibir y validar referencias de transferencia para desbloquear los resultados detallados y la retroalimentación normativa.
- **Optimizado para Easypanel:** Incluye `Dockerfile` multipasos con Node.js 20 Alpine.

## 📦 Despliegue en Easypanel (VPS)
1. Conecta tu repositorio de GitHub: `https://github.com/Leonardop448/Simulacro-Concurso-Procuraduria`
2. En Easypanel, crea una nueva aplicación y selecciona el repositorio.
3. El sistema detectará automáticamente el `Dockerfile`.
4. Configura el puerto de exposición en `3000`.
5. ¡Listo! Tu API estará disponible en tu dominio personalizado (ej: `https://api-simulacro.tudominio.com`).

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)
Co-Authored-By: Claude Code <noreply@anthropic.com>
