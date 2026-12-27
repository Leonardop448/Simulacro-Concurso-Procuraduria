import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, TextInput, Modal } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiService } from '../../src/services/apiService';

export default function ExamResultsScreen() {
  const router = useRouter();
  const { result, mode } = useLocalSearchParams();

  let examResult: any = { id: '', score: 0, percentage: 0, correctAnswers: 0, totalQuestions: 0, passed: false, isPaid: false };
  try {
    if (typeof result === 'string' && result) {
      examResult = { ...examResult, ...JSON.parse(result) };
    }
  } catch {
    // Mantener valores por defecto si el parámetro viene malformado
  }

  const isSimulacro = mode === 'simulacro';

  const [modalVisible, setModalVisible] = useState(false);
  const [userPhone, setUserPhone] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('userPhone').then((stored) => {
      if (stored) setUserPhone(stored);
    });
  }, []);

  const handleVerifyPayment = async () => {
    setModalVisible(true);
  };

  const submitVerification = async () => {
    if (!transactionRef.trim()) {
      Alert.alert("Error", "Ingresa la referencia de la transacción.");
      return;
    }

    try {
      setVerifying(true);
      const response = await apiService.verifyBancolombiaPayment({
        attemptId: examResult.id || 'att-default',
        userPhone: userPhone.trim(),
        transactionReference: transactionRef.trim()
      });
      if (response.success) {
        setModalVisible(false);
        Alert.alert("¡Solicitud Enviada!", "Tu comprobante ha sido enviado al administrador. En breve será verificado y se desbloqueará tu acceso.", [
          { text: "OK", onPress: () => router.replace('/') }
        ]);
      }
    } catch (error) {
      Alert.alert("Error", "No se pudo verificar el pago.");
    } finally {
      setVerifying(false);
    }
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
              {isSimulacro ? "¡Obtén tu Informe Completo!" : "¡Acceso Ilimitado!"}
            </Text>
            <Text className="text-slate-300 text-sm mb-4">
              {isSimulacro
                ? "Realiza un único pago de $10.000 COP para recibir tu informe completo, análisis de puntos a mejorar, explicación detallada de cada respuesta errada con sustento normativo y la posibilidad de generar tu PDF."
                : "Quieres responder preguntas de manera ilimitada, y desbloquear las retroalimentaciones, realiza tu aporte único de $5.000 COP a Bancolombia."}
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

        {/* Modal de Validación de Pago */}
        <Modal
          animationType="slide"
          transparent={true}
          visible={modalVisible}
          onRequestClose={() => setModalVisible(false)}
        >
          <View className="flex-1 justify-center items-center bg-black/70 p-5">
            <View className="bg-slate-800 w-full max-w-md p-6 rounded-3xl border border-slate-700">
              <Text className="text-xl font-bold text-white mb-2 text-center">Verificación de Pago Bancolombia</Text>
              <Text className="text-slate-300 text-sm mb-4 text-center">
                Ingresa la referencia o número de comprobante de tu transferencia de {isSimulacro ? "$10.000" : "$5.000"} COP.
              </Text>

              <TextInput
                className="bg-slate-900 border border-slate-600 rounded-xl p-4 text-white mb-3"
                placeholder="Tu número de celular (opcional si ya lo guardaste)"
                placeholderTextColor="#94a3b8"
                value={userPhone}
                onChangeText={setUserPhone}
                keyboardType="phone-pad"
              />

              <TextInput
                className="bg-slate-900 border border-slate-600 rounded-xl p-4 text-white mb-4"
                placeholder="Ej. TRN-12345678"
                placeholderTextColor="#94a3b8"
                value={transactionRef}
                onChangeText={setTransactionRef}
              />

              <TouchableOpacity
                onPress={submitVerification}
                disabled={verifying}
                className="bg-amber-600 py-4 rounded-xl items-center mb-3"
              >
                <Text className="text-white font-bold">
                  {verifying ? "Verificando..." : "Confirmar Referencia"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                className="bg-slate-700 py-3 rounded-xl items-center"
              >
                <Text className="text-slate-300 font-semibold">Cancelar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </SafeAreaView>
  );
}
