import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { APP_CONFIG } from '../../src/constants/config';

export default function SettingsScreen() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [cargoNivel, setCargoNivel] = useState('Profesional'); // Valor por defecto
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Cargar datos previos si existen
    const loadData = async () => {
      const storedPhone = await AsyncStorage.getItem('userPhone');
      const storedCargo = await AsyncStorage.getItem('userCargo');
      if (storedPhone) setPhone(storedPhone);
      if (storedCargo) setCargoNivel(storedCargo);
    };
    loadData();
  }, []);

  const handleSave = async () => {
    if (!phone) {
      Alert.alert('Error', 'Por favor ingresa tu número de teléfono.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${APP_CONFIG.apiBaseUrl}/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, cargo_nivel: cargoNivel }),
      });

      const data = await response.json();

      if (data.success) {
        await AsyncStorage.setItem('userPhone', phone);
        await AsyncStorage.setItem('userCargo', cargoNivel);
        await AsyncStorage.setItem('userId', data.user.id.toString());
        Alert.alert('Éxito', 'Perfil guardado correctamente.');
        router.back();
      } else {
        Alert.alert('Error', 'No se pudo guardar el perfil.');
      }
    } catch (error) {
      Alert.alert('Error', 'Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900 p-6">
      <View className="flex-row items-center mb-6">
        <TouchableOpacity onPress={() => router.back()} className="mr-4">
          <Text className="text-blue-400 font-bold">← Volver</Text>
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-white">Configuración</Text>
      </View>

      <Text className="text-slate-400 mb-2">Número de teléfono (identificador)</Text>
      <TextInput
        className="bg-slate-800 text-white p-4 rounded-xl mb-6 border border-slate-700"
        placeholder="Ej: 3001234567"
        placeholderTextColor="#64748b"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />

      <Text className="text-slate-400 mb-2">Nivel de cargo objetivo</Text>
      <View className="flex-row flex-wrap gap-2 mb-8">
        {['Asistencial', 'Técnico', 'Profesional', 'Asesor'].map((nivel) => (
          <TouchableOpacity
            key={nivel}
            onPress={() => setCargoNivel(nivel)}
            className={`p-3 rounded-lg ${cargoNivel === nivel ? 'bg-amber-600' : 'bg-slate-800 border border-slate-700'}`}
          >
            <Text className="text-white">{nivel}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        onPress={handleSave}
        disabled={loading}
        className="bg-amber-600 py-4 rounded-xl items-center"
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text className="text-white font-bold text-lg">Guardar Perfil</Text>
        )}
      </TouchableOpacity>
    </SafeAreaView>
  );
}
