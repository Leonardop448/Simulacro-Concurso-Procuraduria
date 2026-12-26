import { View, Text, TouchableOpacity, ScrollView, Image } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { APP_CONFIG, COLORS } from "../src/constants/config";
import { apiService } from "../src/services/apiService";

export default function HomeScreen() {
  const router = useRouter();

  const handleStartExam = async () => {
    try {
      const phone = await AsyncStorage.getItem('userPhone') || '3000000000';
      const userId = await AsyncStorage.getItem('userId') || '1';
      const response = await fetch(`${APP_CONFIG.apiBaseUrl}/study-limit?userId=${userId}`);
      const data = await response.json();

      if (data.limitReached) {
        // Redirigir a resultados para invitar al pago
        router.replace({
          pathname: '/exam/results',
          params: { result: JSON.stringify({ id: '', score: 0, percentage: 0, isPaid: false }), mode: 'study' }
        });
      } else {
        router.push("/practice");
      }
    } catch (error) {
      console.error("Error verificando límite:", error);
      router.push("/practice");
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900 justify-between p-6">
      <ScrollView contentContainerStyle={{ paddingVertical: 20 }}>
        {/* Header institucional */}
        <View className="items-center mb-8">
          <Image
            source={{
              uri: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Logo_tipo_Principal_Procuradur%C3%ADa_General_de_la_Naci%C3%B3n_2026.jpg/960px-Logo_tipo_Principal_Procuradur%C3%ADa_General_de_la_Naci%C3%B3n_2026.jpg",
            }}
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
        <View className="w-full max-w-md self-center bg-slate-800 rounded-2xl p-5 mb-6 border border-slate-700 items-center">
          <Text className="text-amber-400 font-semibold text-lg mb-2 text-center">
            ⚖️ Metodología Oficial
          </Text>
          <Text className="text-slate-300 text-sm leading-6 text-center">
            Presenta tus simulacros de preguntas tipo concurso de méritos
            sincronizadas directamente desde nuestro servidor seguro.
          </Text>

          <View className="mt-4 p-3 bg-slate-900 rounded-lg border border-slate-600">
            <Text className="text-slate-400 text-[11px] text-center italic">
              ⚠️ Aclaración: Esta plataforma es una herramienta de estudio. No
              es posible predecir las preguntas oficiales de los concursos de
              méritos. Este material tiene fines netamente educativos para
              ayudar a familiarizarte con el formato y los temas.
            </Text>
          </View>
        </View>

        {/* Botones de Acción */}
        <View className="space-y-4 items-center">
          <TouchableOpacity
            onPress={handleStartExam}
            className="py-4 px-12 rounded-xl items-center shadow-lg"
            style={{ backgroundColor: '#FEE600' }}
          >
            <Text className="text-slate-900 font-bold text-lg">Comenzar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push("/settings")}
            className="bg-slate-800 border border-slate-700 py-4 px-6 rounded-xl items-center active:bg-slate-700"
          >
            <Text className="text-slate-300 font-semibold text-base text-center">
              Para conservar tus datos guarda tu perfil aquí
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Footer */}
      <View className="items-center py-2">
        <Text className="text-slate-500 text-xs">
          Versión {APP_CONFIG.version} • UnIngeniero Co •{" "}
          {new Date().getFullYear()}
        </Text>
      </View>
    </SafeAreaView>
  );
}
