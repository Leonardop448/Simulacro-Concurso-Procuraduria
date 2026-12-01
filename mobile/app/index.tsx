import { View, Text, TouchableOpacity, ScrollView, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_CONFIG, COLORS } from '../src/constants/config';

export default function HomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-slate-900 justify-between p-6">
      <ScrollView contentContainerStyle={{ paddingVertical: 20 }}>
        {/* Header institucional */}
        <View className="items-center mb-8">
          <Image
            source={{ uri: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Logo_tipo_Principal_Procuradur%C3%ADa_General_de_la_Naci%C3%B3n_2026.jpg/960px-Logo_tipo_Principal_Procuradur%C3%ADa_General_de_la_Naci%C3%B3n_2026.jpg' }}
            className="w-48 h-24 mb-4"
            resizeMode="contain"
          />
          <Text className="text-2xl font-bold text-white text-center mb-2">
            Simulacro del concurso de meritos
          </Text>
          <Text className="text-slate-400 text-center text-sm px-4">
            {APP_CONFIG.appSubtitle}
          </Text>
        </View>

        {/* Tarjeta Informativa / Modelo de Negocio */}
        <View className="bg-slate-800 rounded-2xl p-5 mb-6 border border-slate-700">
          <Text className="text-amber-400 font-semibold text-lg mb-2">
            ⚖️ Metodología Oficial
          </Text>
          <Text className="text-slate-300 text-sm leading-6">
            Presenta tus simulacros de preguntas tipo concurso de méritos sincronizadas directamente desde nuestro servidor seguro.
          </Text>
        </View>

        {/* Botones de Acción */}
        <View className="space-y-4">
          <TouchableOpacity
            onPress={() => router.push('/practice')}
            className="bg-amber-600 py-4 rounded-xl items-center shadow-lg active:bg-amber-700 mb-3"
          >
            <Text className="text-white font-bold text-lg">Comenzar Simulacro</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/settings')}
            className="bg-slate-800 border border-slate-700 py-4 rounded-xl items-center active:bg-slate-700"
          >
            <Text className="text-slate-300 font-semibold text-base">Configuración y Cuenta Bancolombia</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Footer */}
      <View className="items-center py-2">
        <Text className="text-slate-500 text-xs">
          Versión {APP_CONFIG.version} • Conectado a Easypanel VPS
        </Text>
      </View>
    </SafeAreaView>
  );
}
