import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../src/constants/config';
import { apiService } from '../../src/services/apiService';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function ExamResultsScreen() {
  const router = useRouter();
  const { result, mode } = useLocalSearchParams();
  const examResult = JSON.parse(result as string);
  const isSimulacro = mode === 'simulacro';

  const handleVerifyPayment = async () => {
    const phone = await AsyncStorage.getItem('userPhone') || '3000000000';
    const amount = isSimulacro ? "10.000 COP" : "5.000 COP";

    Alert.prompt(
      "Verificación de Pago",
      `Ingresa la referencia de tu transferencia de ${amount} a Bancolombia`,
      async (reference) => {
        if (!reference) return;
        try {
          const response = await apiService.verifyBancolombiaPayment({
            attemptId: examResult.id,
            userPhone: phone,
            transactionReference: reference
          });
          if (response.success) {
            Alert.alert("¡Éxito!", "Pago verificado. Informe detallado desbloqueado.");
            // Aquí recargaríamos la pantalla para mostrar los detalles desbloqueados
          }
        } catch (error) {
          Alert.alert("Error", "No se pudo verificar el pago.");
        }
      }
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900 p-6">
      <ScrollView>
        <Text className="text-3xl font-bold text-white text-center mb-6">Resultados</Text>

        <View className="bg-slate-800 p-6 rounded-3xl mb-6 items-center">
          <Text className="text-slate-400 mb-2">Puntaje Global</Text>
          <Text className={`text-6xl font-bold ${examResult.passed ? 'text-green-500' : 'text-red-500'}`}>
            {examResult.percentage}%
          </Text>
          <Text className="text-white mt-2 font-semibold">
            {examResult.correctAnswers} de {examResult.totalQuestions} aciertos
          </Text>
          {isSimulacro && (
            <Text className="text-slate-300 mt-4 text-center">
              {examResult.passed ? "¡Felicidades! Has aprobado." : "No alcanzaste el puntaje requerido."}
            </Text>
          )}
        </View>

        {!examResult.isPaid && (
          <View className="bg-amber-900/20 p-5 rounded-2xl border border-amber-500/30 mb-6">
            <Text className="text-amber-400 font-bold mb-2">
              {isSimulacro ? "¡Obtén tu Informe Completo!" : "¿Quieres explicaciones detalladas?"}
            </Text>
            <Text className="text-slate-300 text-sm mb-4">
              {isSimulacro
                ? "Realiza un único pago de $10.000 COP para recibir tu informe completo, análisis de puntos a mejorar, explicación detallada de cada respuesta errada con sustento normativo y la posibilidad de generar tu PDF."
                : "Desbloquea las retroalimentaciones normativas y el desglose detallado realizando tu aporte único de $5.000 COP a Bancolombia."}
            </Text>
            <TouchableOpacity
              onPress={handleVerifyPayment}
              className="bg-amber-600 py-3 rounded-xl items-center"
            >
              <Text className="text-white font-bold">Validar Pago ({isSimulacro ? "$10.000" : "$5.000"} COP)</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity
          onPress={() => router.replace('/')}
          className="bg-slate-700 py-4 rounded-xl items-center"
        >
          <Text className="text-white font-bold">Volver al Inicio</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
