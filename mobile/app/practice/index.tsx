import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../src/constants/config';

const CARGOS = [
  { label: 'Profesional', value: 'profesional' },
  { label: 'Asesor', value: 'asesor' },
  { label: 'Técnico', value: 'tecnico' },
  { label: 'Asistencial', value: 'asistencial' },
];

const TIPOS = [
  { label: 'Conocimientos (Eliminatoria)', value: 'conocimientos' },
  { label: 'Comportamentales (Clasificatoria)', value: 'comportamentales' },
];

export default function PracticeConfigScreen() {
  const router = useRouter();
  const [cargo, setCargo] = useState('profesional');
  const [tipo, setTipo] = useState('conocimientos');
  const [isStudyMode, setIsStudyMode] = useState(false);
  const [limit, setLimit] = useState(20);

  const startExam = () => {
    router.push({
      pathname: '/exam/[id]',
      params: {
        id: 'new',
        type: tipo,
        cargo: cargo,
        mode: isStudyMode ? 'study' : 'simulacro',
        limit: limit
      }
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ScrollView className="p-4">
        <Text className="text-2xl font-bold mb-6" style={{ color: COLORS.primary }}>
          Configura tu práctica
        </Text>

        {/* Nivel de Cargo */}
        <View className="mb-6">
          <Text className="text-lg font-semibold mb-3 text-gray-700">Nivel de Cargo</Text>
          <View className="flex-row flex-wrap gap-2">
            {CARGOS.map((c) => (\n              <TouchableOpacity\n                key={c.value}\n                onPress={() => setCargo(c.value)}\n                className={`px-4 py-2 rounded-full border ${cargo === c.value ? 'bg-blue-900 border-blue-900' : 'bg-white border-gray-300'}`}\n              >\n                <Text className={cargo === c.value ? 'text-white' : 'text-gray-600'}>{c.label}</Text>\n              </TouchableOpacity>\n            ))}
          </View>
        </View>

        {/* Tipo de Prueba */}
        <View className="mb-6">
          <Text className="text-lg font-semibold mb-3 text-gray-700">Tipo de Prueba</Text>
          {TIPOS.map((t) => (
            <TouchableOpacity
              key={t.value}
              onPress={() => setTipo(t.value)}
              className={`p-4 mb-2 rounded-xl border ${tipo === t.value ? 'bg-blue-50 border-blue-900' : 'bg-white border-gray-200'}`}
            >
              <Text className={`font-medium ${tipo === t.value ? 'text-blue-900' : 'text-gray-700'}`}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Modo de Práctica */}
        <View className="bg-white p-4 rounded-2xl shadow-sm mb-6 border border-gray-100">
          <View className="flex-row justify-between items-center mb-2">
            <View>
              <Text className="text-lg font-bold text-gray-800">Modo Estudio</Text>
              <Text className="text-gray-500 text-xs">Retroalimentación inmediata</Text>
            </View>
            <Switch
              value={isStudyMode}
              onValueChange={setIsStudyMode}
              trackColor={{ false: '#D1D5DB', true: COLORS.primary }}
            />
          </View>
          <Text className="text-gray-600 text-sm italic">
            {isStudyMode
              ? "Verás la explicación normativa después de cada respuesta."
              : "Simulación real. Verás resultados y retroalimentación al finalizar."}
          </Text>
        </View>

        {/* Cantidad de preguntas */}
        <View className="mb-8">
          <Text className="text-lg font-semibold mb-3 text-gray-700">Preguntas: {limit}</Text>
          <View className="flex-row gap-4">
            {[10, 20, 50, 100].map(n => (
              <TouchableOpacity
                key={n}
                onPress={() => setLimit(n)}
                className={`flex-1 p-3 rounded-lg border items-center ${limit === n ? 'bg-gray-800 border-gray-800' : 'bg-white border-gray-300'}`}
              >
                <Text className={limit === n ? 'text-white font-bold' : 'text-gray-600'}>{n}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity
          onPress={startExam}
          className="bg-blue-900 p-5 rounded-2xl shadow-lg items-center mb-10"
          style={{ backgroundColor: COLORS.primary }}
        >
          <Text className="text-white text-xl font-bold">EMPEZAR AHORA</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
