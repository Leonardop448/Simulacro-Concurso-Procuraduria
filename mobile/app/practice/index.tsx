import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, APP_CONFIG } from '../../src/constants/config';

const CARGOS = [
  { label: 'Profesional', value: 'profesional' },
  { label: 'Asesor', value: 'asesor' },
  { label: 'Técnico', value: 'tecnico' },
  { label: 'Asistencial', value: 'asistencial' },
];

const MODOS = [
  { label: 'Modo Estudio', value: 'study', description: 'Retroalimentación inmediata.' },
  { label: 'Modo Simulacro', value: 'simulacro', description: 'Simulación real, resultados al finalizar.' },
];

export default function PracticeConfigScreen() {
  const router = useRouter();
  const [cargo, setCargo] = useState('profesional');
  const [modo, setModo] = useState('study'); // 'study' o 'simulacro'

  const startExam = async () => {
    if (modo === 'study') {
      try {
        const userId = await AsyncStorage.getItem('userId') || '1';
        const response = await fetch(`${APP_CONFIG.apiBaseUrl}/study-limit?userId=${userId}`);
        const data = await response.json();

        if (data.limitReached) {
          router.replace({
            pathname: '/exam/results',
            params: { result: JSON.stringify({ id: '', score: 0, percentage: 0, isPaid: false }), mode: 'study' }
          });
          return;
        }
      } catch (error) {
        console.error("Error verificando límite:", error);
      }
    }

    router.push({
      pathname: '/exam/[id]',
      params: {
        id: 'new',
        type: 'conocimientos',
        cargo: cargo,
        mode: modo,
        limit: modo === 'study' ? 20 : 100
      }
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900">
      <ScrollView className="p-4">
        <View className="flex-row items-center mb-6">
          <TouchableOpacity onPress={() => router.back()} className="mr-4">
            <Text className="font-bold" style={{ color: '#FEE600' }}>← Volver</Text>
          </TouchableOpacity>
          <Text className="text-2xl font-bold text-white">
            Configura tu práctica
          </Text>
        </View>

        {/* Nivel de Cargo */}
        <View className="mb-6">
          <Text className="text-lg font-semibold mb-3 text-gray-300">Nivel de Cargo</Text>
          <View className="flex-row flex-wrap gap-2">
            {CARGOS.map((c) => (
              <TouchableOpacity
                key={c.value}
                onPress={() => setCargo(c.value)}
                className={`px-4 py-2 rounded-full border ${cargo === c.value ? 'bg-blue-900 border-blue-700' : 'bg-slate-800 border-gray-600'}`}
              >
                <Text className={cargo === c.value ? 'text-white' : 'text-gray-400'}>{c.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Modo de Práctica */}
        <View className="mb-8">
          <Text className="text-lg font-semibold mb-3 text-gray-300">Selecciona el Modo</Text>
          {MODOS.map((m) => (
            <TouchableOpacity
              key={m.value}
              onPress={() => setModo(m.value)}
              className={`p-4 mb-3 rounded-2xl border ${modo === m.value ? 'bg-blue-900 border-blue-700' : 'bg-slate-800 border-gray-600'}`}
            >
              <Text className="font-bold text-gray-100">{m.label}</Text>
              <Text className="text-gray-400 text-sm">{m.description}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          onPress={startExam}
          className="p-5 rounded-2xl shadow-lg items-center mb-10"
          style={{ backgroundColor: '#FEE600' }}
        >
          <Text className="text-slate-900 text-xl font-bold">EMPEZAR AHORA</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

