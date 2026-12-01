import { Platform } from 'react-native';

const DEFAULT_API_URL = Platform.select({
  android: 'http://10.0.2.2:3000/api/v1',
  default: 'http://localhost:3000/api/v1',
});

export const APP_CONFIG = {
  appName: "Simulacro para el concurso de Méritos",
  appSubtitle: "Preparación Concursos de Méritos - Procuraduría General de la Nación",
  version: "1.0.0",
  bundleIdentifier: "com.procuraduria.simulacro",
  packageName: "com.procuraduria.simulacro",
  // Conexión al backend (10.0.2.2 en emulador Android para conectar al localhost de la máquina host)
  apiBaseUrl: process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL,
  paymentDetails: {
    bankName: "Bancolombia",
    accountType: "Ahorros",
    accountNumber: "91293630343",
    accountHolder: "Jose Leonardo Pulgarin C",
    nitHolder: "1112768898-0",
    plans: {
      estudio: { amountCOP: 5000, amountFormatted: "$5.000 COP" },
      simulacro: { amountCOP: 10000, amountFormatted: "$10.000 COP" }
    }
  }
};

export const COLORS = {
  primary: '#0F2C59',      // Azul institucional sobrio PGN
  primaryDark: '#08162E',
  accent: '#C5A880',       // Dorado institucional elegante
  backgroundLight: '#F8F9FA',
  backgroundDark: '#121212',
  cardLight: '#FFFFFF',
  cardDark: '#1E1E1E',
  textLight: '#212529',
  textDark: '#E9ECEF',
  success: '#198754',
  danger: '#DC3545',
  gray: '#6C757D',
};
