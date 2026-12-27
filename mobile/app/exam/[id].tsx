import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, apiService } from '../../src/services/apiService';
import { Question } from '../../src/types';
import { COLORS } from '../../src/constants/config';

export default function ExamExecutionScreen() {
  const { type, cargo, mode, limit } = useLocalSearchParams();
  const examMode = Array.isArray(mode) ? mode[0] : (mode ?? 'simulacro');
  const router = useRouter();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [shuffledOptions, setShuffledOptions] = useState<Record<string, [string, string][]>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showFeedback, setShowFeedback] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [studyLimitMessage, setStudyLimitMessage] = useState('');

  useEffect(() => {
    loadQuestions();
  }, []);

  const loadQuestions = async () => {
    try {
      setLoading(true);
      // Limitamos a 20 preguntas en modo estudio
      const limitConfig = mode === 'study' ? 20 : 100;

      const data = await apiService.getQuestions({
        type: type as any,
        cargo: cargo as string,
        mode: examMode,
        limit: limitConfig
      });
      setQuestions(data.questions);

      // Mezclar opciones al cargar las preguntas mapeando con su clave original correcta
      const newShuffledOptions: Record<string, [string, string][]> = {};
      data.questions.forEach(q => {
        const entries = Object.entries(q.opciones) as [string, string][];
        // Barajar las entradas completas [key, value] para que la respuesta correcta siga unida a su texto original
        const shuffled = [...entries];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }

        // Asignar letras visuales fijas (A, B, C, D) pero manteniendo el vínculo con la clave real o actualizando la clave visual
        // Si mostramos la letra visual (index 0, 1, 2, 3 -> A, B, C, D), debemos saber cuál de estas opciones es la respuesta correcta.
        // Una forma limpia y robusta: guardar un arreglo de [displayKey, text, originalKey] o simplemente reasignar las letras A, B, C, D a las opciones barajadas y actualizar cuál es la respuesta correcta para esa pregunta.

        newShuffledOptions[q.id] = shuffled.map(([origKey, text], idx) => {
          const visualKey = ['A', 'B', 'C', 'D'][idx];
          return [visualKey, text, origKey] as any;
        });
      });
      setShuffledOptions(newShuffledOptions);
    } catch (error) {
      if (error instanceof ApiError && error.limitReached) {
        setLimitReached(true);
        setStudyLimitMessage('Has alcanzado las 20 preguntas gratuitas de estudio hoy. Realiza un pago de $5.000 COP para continuar con preguntas ilimitadas.');
        return;
      }
      Alert.alert('Error', 'No se pudieron cargar las preguntas del servidor.');
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (option: string) => {
    if (showFeedback) return;
    const questionId = questions[currentIndex].id;
    setAnswers(prev => ({ ...prev, [questionId]: option }));
    if (mode === 'study') {
      setShowFeedback(true);
    }
  };

  const handleNext = async () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setShowFeedback(false);
    } else {
      await finishExam();
    }
  };

  const finishExam = async () => {
    try {
      setLoading(true);
      const formattedAnswers = Object.entries(answers).map(([id, option]) => ({
        questionId: id,
        selectedOption: option
      }));

      const result = await apiService.submitExam(formattedAnswers, examMode);

      if (examMode === 'study' && result.limitReached) {
        setLimitReached(true);
        setStudyLimitMessage(`Has alcanzado las 20 preguntas gratuitas de estudio hoy. Realiza un pago de $5.000 COP para continuar con preguntas ilimitadas.`);
        setLoading(false);
        return;
      }

      router.replace({
        pathname: '/exam/results',
        params: { result: JSON.stringify(result), mode: examMode }
      });
    } catch (error) {
      Alert.alert('Error', 'No se pudo enviar el examen.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-slate-900">
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text className="mt-4 text-gray-400">Cargando...</Text>
      </View>
    );
  }

  // Pantalla de límite alcanzado (Modo Estudio)
  if (limitReached) {
    return (
      <SafeAreaView className="flex-1 bg-slate-900 p-6">
        <Text className="text-center text-xl font-bold text-red-400 mb-4">
          Límite Diario Alcanzado
        </Text>
        <Text className="text-center text-gray-300 mb-8">
          {studyLimitMessage}
        </Text>
        <TouchableOpacity
          onPress={() => router.replace('/')}
          className="bg-red-900 py-4 rounded-xl items-center"
        >
          <Text className="text-white font-bold">Volver al Inicio</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const currentQuestion = questions[currentIndex];
  if (!currentQuestion) return null;

  const selectedOption = answers[currentQuestion.id];
  const isCorrect = selectedOption === currentQuestion.respuesta_correcta;

  return (
    <SafeAreaView className="flex-1 bg-slate-900">
      {/* Header / Progreso */}
      <View className="px-4 py-3 border-b border-gray-100 flex-row justify-between items-center">
        <Text className="font-bold text-gray-400">
          {mode === 'study' ? 'Modo Estudio' : `Pregunta ${currentIndex + 1} de ${questions.length}`}
        </Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-red-500 font-medium">Salir</Text>
        </TouchableOpacity>
      </View>

      <ScrollView className="flex-1 px-5 py-4">
        {/* Ejes Temáticos */}
        <View className="flex-row gap-2 mb-4">
          {currentQuestion.ejes_tematicos.map(eje => (
            <View key={eje} className="bg-blue-50 px-2 py-1 rounded">
              <Text className="text-blue-700 text-[10px] uppercase font-bold">{eje.replace('_', ' ')}</Text>
            </View>
          ))}
        </View>

        {/* Enunciado */}
        <Text className="text-lg text-white leading-7 font-semibold mb-6">
          {currentQuestion.enunciado}
        </Text>

        {/* Opciones */}
        {(shuffledOptions[currentQuestion.id] || Object.entries(currentQuestion.opciones).map(([k, v]) => [k, v, k])).map((item: any) => {
          const visualKey = item[0];
          const value = item[1];
          const originalKey = item[2] || item[0];

          let bgColor = 'bg-white';
          let borderColor = 'border-gray-200';

          const isOptionCorrect = originalKey === currentQuestion.respuesta_correcta;
          const isSelected = selectedOption === originalKey;

          if (isSelected) {
            if (showFeedback) {
              bgColor = isCorrect ? 'bg-green-50' : 'bg-red-50';
              borderColor = isCorrect ? 'border-green-500' : 'border-red-500';
            } else {
              bgColor = 'bg-blue-50';
              borderColor = 'border-blue-900';
            }
          } else if (showFeedback && isOptionCorrect) {
            bgColor = 'bg-green-50';
            borderColor = 'border-green-500';
          }

          return (
            <TouchableOpacity
              key={visualKey}
              onPress={() => handleSelectOption(originalKey)}
              disabled={showFeedback}
              className={`p-4 mb-3 rounded-2xl border-2 flex-row items-center ${bgColor} ${borderColor}`}
            >
              <View className={`w-8 h-8 rounded-full items-center justify-center mr-3 ${isSelected ? 'bg-blue-900' : 'bg-gray-100'}`}>
                <Text className={`font-bold ${isSelected ? 'text-white' : 'text-gray-500'}`}>{visualKey}</Text>
              </View>
              <Text className="flex-1 text-gray-700 leading-5">{value}</Text>
            </TouchableOpacity>
          );
        })}

        {/* Retroalimentación en Modo Estudio */}
        {showFeedback && (
          <View className={`mt-4 p-5 rounded-3xl border ${isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
            <Text className={`font-bold text-lg mb-2 ${isCorrect ? 'text-green-800' : 'text-red-800'}`}>
              {isCorrect ? '¡Correcto! (Verdadero)' : 'Respuesta Incorrecta (Falso)'}
            </Text>
            <Text className="text-gray-700 leading-6 mb-3">
              {currentQuestion.retroalimentacion_normativa}
            </Text>
            <Text className="text-gray-500 text-xs font-bold uppercase">
              Vigencia: {currentQuestion.vigencia_normativa}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Footer / Navegación */}
      <View className="p-5 border-t border-gray-100">
        <TouchableOpacity
          onPress={handleNext}
          className="bg-blue-900 p-4 rounded-2xl items-center"
          style={{ backgroundColor: COLORS.primary }}
        >
          <Text className="text-white font-bold text-lg">
            {currentIndex === questions.length - 1 ? 'FINALIZAR' : 'SIGUIENTE'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}