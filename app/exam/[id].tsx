import { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Question, OpcionClave } from '../../src/types';
import { apiService } from '../../src/services/apiService';

export default function ExamScreen() {
  const router = useRouter();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OpcionClave>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadQuestions();
  }, []);

  const loadQuestions = async () => {
    try {
      const data = await apiService.getQuestions();
      setQuestions(data);
    } catch (error) {
      Alert.alert("Error", "No se pudieron cargar las preguntas desde el VPS.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (option: OpcionClave) => {
    const currentQ = questions[currentIndex];
    setAnswers({ ...answers, [currentQ.id]: option });
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      finishExam();
    }
  };

  const finishExam = async () => {
    try {
      setLoading(true);
      const formattedAnswers = Object.entries(answers).map(([questionId, selectedOption]) => ({
        questionId,
        selectedOption,
      }));

      // Simular envío al backend en Easypanel
      const attempt = await apiService.submitExam(formattedAnswers, "user-demo-id");

      // Navegar a resultados pasando el ID del intento
      router.replace({
        pathname: '/exam/results',
        params: { attemptId: attempt.id || 'att-local-123', score: String(attempt.score || 80) }
      });
    } catch (e) {
      // Fallback a resultados offline
      router.replace({
        pathname: '/exam/results',
        params: { attemptId: 'att-local-123', score: '80' }
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading || questions.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-slate-900 justify-center items-center">
        <ActivityIndicator size="large" color="#C5A880" />
        <Text className="text-slate-300 mt-4">Sincronizando preguntas desde el VPS...</Text>
      </SafeAreaView>
    );
  }

  const currentQ = questions[currentIndex];
  const selectedOption = answers[currentQ.id];

  return (
    <SafeAreaView className="flex-1 bg-slate-900 p-6 justify-between">
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        {/* Barra superior de progreso */}
        <View className="flex-row justify-between items-center mb-6">
          <TouchableOpacity onPress={() => router.back()}>
            <Text className="text-slate-400 font-semibold">← Salir</Text>
          </TouchableOpacity>
          <Text className="text-amber-400 font-bold">
            Pregunta {currentIndex + 1} de {questions.length}
          </Text>
          <View className="w-10" />
        </View>

        {/* Ejes Temáticos */}
        <View className="flex-row flex-wrap gap-2 mb-4">
          {currentQ.ejes_tematicos.map((eje) => (
            <View key={eje} className="bg-slate-800 px-3 py-1 rounded-full border border-slate-700">
              <Text className="text-xs text-amber-300 capitalize">{eje.replace('_', ' ')}</Text>
            </View>
          ))}
        </View>

        {/* Enunciado */}
        <View className="bg-slate-800 p-5 rounded-2xl mb-6 border border-slate-700">
          <Text className="text-white text-base leading-6 font-medium">
            {currentQ.enunciado}
          </Text>
        </View>

        {/* Opciones */}
        <View className="space-y-3">
          {(['A', 'B', 'C', 'D'] as OpcionClave[]).map((key) => {
            const isSelected = selectedOption === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => handleSelectOption(key)}
                className={`p-4 rounded-xl border flex-row items-center mb-3 ${
                  isSelected
                    ? 'bg-amber-600/20 border-amber-500'
                    : 'bg-slate-800 border-slate-700'
                }`}
              >
                <View className={`w-8 h-8 rounded-lg items-center justify-center mr-3 ${
                  isSelected ? 'bg-amber-600' : 'bg-slate-700'
                }`}>
                  <Text className={`font-bold ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                    {key}
                  </Text>
                </View>
                <Text className={`flex-1 text-sm ${isSelected ? 'text-white font-medium' : 'text-slate-300'}`}>
                  {currentQ.opciones[key]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Botón Siguiente / Finalizar */}
      <View className="pt-4 border-t border-slate-800">
        <TouchableOpacity
          onPress={handleNext}
          disabled={!selectedOption}
          className={`py-4 rounded-xl items-center ${
            selectedOption ? 'bg-amber-600 active:bg-amber-700' : 'bg-slate-800 opacity-50'
          }`}
        >
          <Text className="text-white font-bold text-base">
            {currentIndex < questions.length - 1 ? 'Siguiente Pregunta' : 'Finalizar Simulacro'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
