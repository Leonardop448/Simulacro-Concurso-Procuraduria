import AsyncStorage from '@react-native-async-storage/async-storage';
import { Question, ExamAttempt } from '../types';
import { APP_CONFIG } from '../constants/config';

export class ApiError extends Error {
  status: number;
  limitReached?: boolean;

  constructor(message: string, status: number, limitReached?: boolean) {
    super(message);
    this.status = status;
    this.limitReached = limitReached;
  }
}

class ApiService {
  private sessionPromise: Promise<string> | null = null;

  async ensureSession(forceRefresh = false): Promise<string> {
    if (!forceRefresh) {
      const existingToken = await AsyncStorage.getItem('authToken');
      if (existingToken) {
        return existingToken;
      }
    }

    if (this.sessionPromise && !forceRefresh) {
      return this.sessionPromise;
    }

    this.sessionPromise = (async () => {
      const response = await fetch(`${APP_CONFIG.apiBaseUrl}/users/guest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new ApiError(`Error HTTP: ${response.status}`, response.status);
      }

      const data = await response.json();
      if (!data.token || !data.user?.id) {
        throw new ApiError('No se pudo obtener una sesión válida del servidor.', 500);
      }

      await AsyncStorage.setItem('authToken', data.token);
      await AsyncStorage.setItem('userId', String(data.user.id));
      return data.token as string;
    })();

    try {
      return await this.sessionPromise;
    } finally {
      this.sessionPromise = null;
    }
  }

  private async request<T>(
    endpoint: string,
    options?: RequestInit,
    requiresAuth = true
  ): Promise<T> {
    const url = `${APP_CONFIG.apiBaseUrl}${endpoint}`;

    const executeFetch = async (token?: string) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(options?.headers as Record<string, string>),
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      return fetch(url, {
        ...options,
        headers,
      });
    };

    try {
      let token = requiresAuth ? await this.ensureSession() : await AsyncStorage.getItem('authToken') || undefined;
      let response = await executeFetch(token);

      if (response.status === 401 && requiresAuth) {
        await AsyncStorage.removeItem('authToken');
        token = await this.ensureSession(true);
        response = await executeFetch(token);
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new ApiError(
          data.error || `Error HTTP: ${response.status}`,
          response.status,
          Boolean(data.limitReached)
        );
      }

      return data as T;
    } catch (error) {
      console.warn(`[ApiService] Error en ${endpoint}:`, error);
      throw error;
    }
  }

  async registerUser(params: {
    phone: string;
    cargo_nivel: string;
    pin: string;
  }): Promise<{ success: boolean; user: { id: number; phone: string; cargo_nivel: string }; token: string }> {
    const data = await this.request<{
      success: boolean;
      user: { id: number; phone: string; cargo_nivel: string };
      token: string;
    }>(
      '/users/register',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      false
    );

    if (data.success && data.token && data.user?.id) {
      await AsyncStorage.setItem('authToken', data.token);
      await AsyncStorage.setItem('userId', String(data.user.id));
    }

    return data;
  }

  async getStudyLimit(): Promise<{
    userId: number;
    totalQuestions24h: number;
    limitReached: boolean;
    limit: number;
    canAttemptMore: boolean;
    isPaid: boolean;
  }> {
    return await this.request('/study-limit');
  }

  // Obtener preguntas filtradas y aleatorias
  async getQuestions(params: {
    type?: 'conocimientos' | 'comportamentales';
    cargo?: string;
    eje?: string;
    mode?: string;
    limit?: number;
  }): Promise<{ questions: Question[]; totalAvailable: number }> {
    const query = new URLSearchParams();
    if (params.type) query.append('type', params.type);
    if (params.cargo) query.append('cargo', params.cargo);
    if (params.eje) query.append('eje', params.eje);
    if (params.mode) query.append('mode', params.mode);
    if (params.limit) query.append('limit', params.limit.toString());

    return await this.request<{ questions: Question[]; totalAvailable: number }>(`/questions?${query.toString()}`);
  }

  // Enviar examen resuelto (el servidor identifica al usuario desde el token firmado)
  async submitExam(answers: { questionId: string; selectedOption: string }[], mode: string): Promise<ExamAttempt> {
    return await this.request<ExamAttempt>('/exams/submit', {
      method: 'POST',
      body: JSON.stringify({ answers, mode }),
    });
  }

  // Verificar pago Bancolombia
  async verifyBancolombiaPayment(paymentData: {
    attemptId: string;
    userPhone: string;
    transactionReference: string;
  }): Promise<{ success: boolean; isPaid: boolean; message: string }> {
    return await this.request<{ success: boolean; isPaid: boolean; message: string }>('/payments/verify-bancolombia', {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });
  }
}

export const apiService = new ApiService();
