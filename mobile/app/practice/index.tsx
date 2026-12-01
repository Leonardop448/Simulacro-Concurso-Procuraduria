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

const MODOS = [
  { label: 'Modo Estudio', value: 'study', description: 'Retroalimentación inmediata, máx 20 preguntas.' },
  { label: 'Modo Simulacro', value: 'simulacro', description: 'Simulación real, resultados al finalizar.' },
];

export default function PracticeConfigScreen() {
  const router = useRouter();
  const [cargo, setCargo] = useState('profesional');
  const [modo, setModo] = useState('study'); // 'study' o 'simulacro'

  const startExam = () => {
    router.push({
      pathname: '/exam/[id]',
      params: {
        id: 'new',
        type: 'conocimientos', // O hacer selector de tipo si es necesario
        cargo: cargo,
        mode: modo,
        limit: modo === 'study' ? 20 : 100 // Lógica de límite según modo
      }
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900">
      <ScrollView className="p-4">
        <View className="flex-row items-center mb-6">
          <TouchableOpacity onPress={() => router.back()} className="mr-4">
            <Text className="font-bold" style={{ color: COLORS.primary }}>← Volver</Text>
          </TouchableOpacity>
          <Text className="text-2xl font-bold" style={{ color: COLORS.primary }}>
            Configura tu práctica
          </Text>
        </View>

        {/* Nivel de Cargo */}
        <View className="mb-6">
          <Text className="text-lg font-semibold mb-3 text-gray-700">Nivel de Cargo</Text>
          <View className="flex-row flex-wrap gap-2">
            {CARGOS.map((c) => (
              <TouchableOpacity
                key={c.value}
                onPress={() => setCargo(c.value)}
                className={`px-4 py-2 rounded-full border ${cargo === c.value ? 'bg-blue-900 border-blue-900' : 'bg-white border-gray-300'}`}
              >
                <Text className={cargo === c.value ? 'text-white' : 'text-gray-600'}>{c.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Modo de Práctica */}
        <View className="mb-8">
          <Text className="text-lg font-semibold mb-3 text-gray-700">Selecciona el Modo</Text>
          {MODOS.map((m) => (
            <TouchableOpacity
              key={m.value}
              onPress={() => setModo(m.value)}
              className={`p-4 mb-3 rounded-2xl border ${modo === m.value ? 'bg-blue-50 border-blue-900' : 'bg-white border-gray-200'}`}
            >
              <Text className="font-bold text-gray-800">{m.label}</Text>
              <Text className="text-gray-500 text-sm">{m.description}</Text>
            </TouchableOpacity>
          ))}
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

