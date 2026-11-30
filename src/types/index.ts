export type EjeTematico =
  | 'constitucional'
  | 'administrativo'
  | 'disciplinario'
  | 'derechos_humanos'
  | 'nucleo_basico';

export type NivelCargo = 'profesional' | 'asesor' | 'tecnico' | 'asistencial';

export type OpcionClave = 'A' | 'B' | 'C' | 'D';

export interface Question {
  id: string;
  ejes_tematicos: EjeTematico[];
  nivel_cargo: NivelCargo[];
  enunciado: string;
  opciones: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  respuesta_correcta: OpcionClave;
  retroalimentacion_normativa: string;
  vigencia_normativa: string; // Formato YYYY-MM-DD
}

export interface ExamAttempt {
  id: string;
  userId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  isPaid: boolean; // Controla si pagó los $5.000 COP para ver correcciones
  answers: {
    questionId: string;
    selectedOption: OpcionClave;
    isCorrect: boolean;
  }[];
  createdAt: string;
}

export interface BancolombiaPaymentRequest {
  attemptId: string;
  userPhone: string;
  userEmail: string;
  transactionReference: string; // Número de comprobante de la transferencia Bancolombia
  amount: number; // 5000 COP
}
