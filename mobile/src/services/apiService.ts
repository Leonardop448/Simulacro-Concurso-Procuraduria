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
      console.warn(`[ApiService] Error en ${endpoint}:`, error);
      throw error;
    }
  }

  // Obtener preguntas filtradas y aleatorias
  async getQuestions(params: {
    type?: 'conocimientos' | 'comportamentales';
    cargo?: string;
    eje?: string;
    limit?: number;
  }): Promise<{ questions: Question[], totalAvailable: number }> {
    const query = new URLSearchParams();
    if (params.type) query.append('type', params.type);
    if (params.cargo) query.append('cargo', params.cargo);
    if (params.eje) query.append('eje', params.eje);
    if (params.limit) query.append('limit', params.limit.toString());

    return await this.request<{ questions: Question[], totalAvailable: number }>(`/questions?${query.toString()}`);
  }

  // Enviar examen resuelto
  async submitExam(answers: { questionId: string; selectedOption: string }[], userId: string, mode: string): Promise<ExamAttempt> {
    return await this.request<ExamAttempt>('/exams/submit', {
      method: 'POST',
      body: JSON.stringify({ answers, userId, mode }),
    });
  }

  // Verificar pago Bancolombia
  async verifyBancolombiaPayment(paymentData: {
    attemptId: string;
    userPhone: string;
    transactionReference: string
  }): Promise<{ success: boolean; isPaid: boolean; message: string }> {
    return await this.request<{ success: boolean; isPaid: boolean; message: string }>('/payments/verify-bancolombia', {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });
  }
}

export const apiService = new ApiService();
