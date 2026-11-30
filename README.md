# Simulacro PGN — Preparación Concurso Procuraduría General de la Nación

Plataforma integral para la preparación de los Concursos de Méritos de la Procuraduría General de la Nación (PGN), compuesta por una aplicación móvil (React Native / Expo) y un servicio backend REST (Node.js / Express).

---

## 📁 Estructura del Repositorio

- **`backend/`**: API REST en Node.js y Express encargada del banco de preguntas, calificación de simulacros, persistencia de intentos y verificación de pagos.
- **`mobile/`**: Aplicación móvil multiplataforma desarrollada con React Native, Expo Router y NativeWind (Tailwind CSS).
- **`SubirPreguntas/`**: Scripts de carga masiva (`subir_preguntas.py`) y bancos de preguntas estructurados en formato JSON por lotes y ejes temáticos.

---

## 🚀 Características del Backend

- **Banco de Preguntas Especializado:** Preguntas organizadas por ejes temáticos (Derecho Disciplinario, Constitucional, Función Preventiva, Gestión Pública, etc.) y niveles de cargo (Asistencial, Técnico, Profesional, Asesor).
- **Calificación Automatizada:** Algoritmo que evalúa las respuestas en tiempo real, calculando puntajes totales, porcentajes y aprobados.
- **Gestión de Pagos Bancolombia (\$5.000 COP):** Verificación de comprobantes y referencias de transferencia para desbloquear resultados detallados y retroalimentación con sustento normativo.
- **Optimizado para Contenedores:** Imagen ligera basada en Node.js 20 Alpine (`backend/Dockerfile`).

---

## 📡 Endpoints Principales de la API

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/` | Información general del servicio y endpoints disponibles |
| `GET` | `/api/v1/health` | Estado del servicio y conteo de preguntas en base de datos |
| `GET` | `/api/v1/questions` | Consulta de preguntas con filtros (`type`, `cargo`, `eje`, `limit`) |
| `POST` | `/api/v1/questions` | Registro o actualización de preguntas (Administración) |
| `POST` | `/api/v1/exams/submit` | Envío de respuestas y calificación del simulacro |
| `POST` | `/api/v1/payments/verify-bancolombia` | Verificación de referencia de pago para liberar resultados |

---

## 📦 Despliegue en Easypanel (VPS)

1. Conecta tu repositorio de GitHub: [Simulacro Concurso Procuraduría](https://github.com/Leonardop448/Simulacro-Concurso-Procuraduria).
2. En Easypanel, crea una nueva aplicación y selecciona el repositorio vinculado.
3. **Configuración de Build:**
   - **Root Directory / Build Path:** Establece `backend`.
   - **Dockerfile Path:** `Dockerfile` (o `backend/Dockerfile` si el Root Directory se mantiene en la raíz).
4. **Configuración de Red / Puerto:**
   - Define el puerto en `3000`.
5. **Persistencia (Opcional):**
   - Configura un volumen en `/app/data` para persistir los archivos `questions-seed.json`.
6. Tu API estará lista y disponible en tu dominio personalizado (por ejemplo: `https://api-simulacro.tudominio.com`).

---

## 🛠️ Ejecución en Entorno Local

### Backend (API)
```bash
cd backend
npm install
npm start
```
El servidor quedará en ejecución en `http://localhost:3000`.

### Aplicación Móvil (Expo)
```bash
cd mobile
npm install
npx expo start
```
