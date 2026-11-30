import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiService } from '../../src/services/apiService';
import { Question } from '../../src/types';
import { COLORS } from '../../src/constants/config';

export default function ExamExecutionScreen() {
  const { type, cargo, mode, limit } = useLocalSearchParams();
  const router = useRouter();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    loadQuestions();
  }, []);

  const loadQuestions = async () => {
    try {
      setLoading(true);
      const data = await apiService.getQuestions({
        type: type as any,
        cargo: cargo as string,
        limit: parseInt(limit as string) || 20
      });
      setQuestions(data.questions);
    } catch (error) {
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

  const nextQuestion = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setShowFeedback(false);
    } else {
      finishExam();
    }
  };

  const finishExam = async () => {
    try {
      setLoading(true);
      const formattedAnswers = Object.entries(answers).map(([id, option]) => ({
        questionId: id,
        selectedOption: option
      }));

      const result = await apiService.submitExam(formattedAnswers, 'user-123'); // ID harcodeado temporal

      router.replace({
        pathname: '/exam/results',
        params: { result: JSON.stringify(result) }
      });
    } catch (error) {
      Alert.alert('Error', 'No se pudo enviar el examen.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-white">
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text className="mt-4 text-gray-500">Cargando simulacro...</Text>
      </View>
    );
  }

  const currentQuestion = questions[currentIndex];
  if (!currentQuestion) return null;

  const selectedOption = answers[currentQuestion.id];
  const isCorrect = selectedOption === currentQuestion.respuesta_correcta;

  return (
    <SafeAreaView className="flex-1 bg-white">
      {/* Header / Progreso */}
      <View className="px-4 py-3 border-b border-gray-100 flex-row justify-between items-center">
        <Text className="font-bold text-gray-400">Pregunta {currentIndex + 1} de {questions.length}</Text>
        <TouchableOpacity onPress={() => Alert.alert('Salir', '¿Seguro que quieres abandonar?', [{text: 'Cancelar'}, {text: 'Salir', onPress: () => router.back()}])}>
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
        <Text className="text-lg text-gray-800 leading-7 font-semibold mb-6">
          {currentQuestion.enunciado}
        </Text>

        {/* Opciones */}
        {Object.entries(currentQuestion.opciones).map(([key, value]) => {
          let bgColor = 'bg-white';
          let borderColor = 'border-gray-200';
          let textColor = 'text-gray-700';

          if (selectedOption === key) {
            if (showFeedback) {
              bgColor = isCorrect ? 'bg-green-50' : 'bg-red-50';
              borderColor = isCorrect ? 'border-green-500' : 'border-red-500';
            } else {
              bgColor = 'bg-blue-50';
              borderColor = 'border-blue-900';
            }
          } else if (showFeedback && key === currentQuestion.respuesta_correcta) {
            bgColor = 'bg-green-50';
            borderColor = 'border-green-500';
          }

          return (
            <TouchableOpacity
              key={key}
              onPress={() => handleSelectOption(key)}
              disabled={showFeedback}
              className={`p-4 mb-3 rounded-2xl border-2 flex-row items-center ${bgColor} ${borderColor}`}
            >
              <View className={`w-8 h-8 rounded-full items-center justify-center mr-3 ${selectedOption === key ? 'bg-blue-900' : 'bg-gray-100'}`}>
                <Text className={`font-bold ${selectedOption === key ? 'text-white' : 'text-gray-500'}`}>{key}</Text>
              </View>
              <Text className="flex-1 text-gray-700 leading-5">{value}</Text>
            </TouchableOpacity>
          );
        })}

        {/* Retroalimentación en Modo Estudio */}
        {showFeedback && (
          <View className={`mt-4 p-5 rounded-3xl border ${isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
            <Text className={`font-bold text-lg mb-2 ${isCorrect ? 'text-green-800' : 'text-red-800'}`}>
              {isCorrect ? '¡Correcto!' : 'Respuesta Incorrecta'}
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
        {(mode === 'simulacro' || showFeedback) && (
          <TouchableOpacity
            onPress={nextQuestion}
            className="bg-blue-900 p-4 rounded-2xl items-center"
            style={{ backgroundColor: COLORS.primary }}
          >
            <Text className="text-white font-bold text-lg">
              {currentIndex === questions.length - 1 ? 'FINALIZAR' : 'SIGUIENTE'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}
