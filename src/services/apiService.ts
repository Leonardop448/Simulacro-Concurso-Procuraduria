import { Question, ExamAttempt, BancolombiaPaymentRequest } from '../types';
import { APP_CONFIG } from '../constants/config';

class ApiService {
  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const url = `${APP_CONFIG.apiBaseUrl}${endpoint}`;
    try {
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...options?.headers,
        },
        ...options,
      });

      if (!response.ok) {
        throw new Error(`Error HTTP: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.warn(`[ApiService] Usando modo offline/fallback para ${endpoint}:`, error);
      throw error;
    }
  }

  // Obtener preguntas desde Easypanel
  async getQuestions(cargo?: string): Promise<Question[]> {
    try {
      const query = cargo ? `?cargo=${cargo}` : '';
      return await this.request<Question[]>(`/questions${query}`);
    } catch (e) {
      // Retornar semilla de respaldo en caso de no haber conexión al VPS aún
      return [
        {
          id: "PGN-001",
          ejes_tematicos: ["constitucional", "nucleo_basico"],
          nivel_cargo: ["profesional", "asesor", "tecnico", "asistencial"],
          enunciado: "De acuerdo con la Constitución Política de Colombia y el régimen disciplinario, la Procuraduría General de la Nación ejerce el control disciplinario...",
          opciones: {
            A: "Los Ministros de Despacho",
            B: "Los miembros del Congreso de la República",
            C: "Los gobernadores y alcaldes de ciudades capitales",
            D: "Los directores de departamentos administrativos"
          },
          respuesta_correcta: "B",
          retroalimentacion_normativa: "Conforme al artículo 277 de la Constitución Política y la Ley 1952 de 2019...",
          vigencia_normativa: "2026-11-30"
        }
      ];
    }
  }

  // Enviar examen resuelto para calificación en VPS
  async submitExam(answers: { questionId: string; selectedOption: string }[], userId: string): Promise<ExamAttempt> {
    return await this.request<ExamAttempt>('/exams/submit', {
      method: 'POST',
      body: JSON.stringify({ answers, userId }),
    });
  }

  // Registrar comprobante de pago Bancolombia ($5.000 COP)
  async verifyBancolombiaPayment(paymentData: BancolombiaPaymentRequest): Promise<{ success: boolean; isPaid: boolean; message: string }> {
    return await this.request<{ success: boolean; isPaid: boolean; message: string }>('/payments/verify-bancolombia', {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });
  }
}

export const apiService = new ApiService();
