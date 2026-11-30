import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_CONFIG } from '../../src/constants/config';

export default function SettingsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-slate-900 p-6">
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        {/* Header */}
        <View className="flex-row items-center mb-6">
          <TouchableOpacity onPress={() => router.back()} className="mr-4">
            <Text className="text-amber-400 font-semibold text-base">← Volver</Text>
          </TouchableOpacity>
          <Text className="text-xl font-bold text-white">Configuración y Pagos</Text>
        </View>

        {/* Tarjeta de Cuenta Bancolombia */}
        <View className="bg-slate-800 rounded-2xl p-5 mb-6 border border-slate-700">
          <Text className="text-amber-400 font-bold text-base mb-2">
            🏦 Cuenta Bancolombia Oficial
          </Text>
          <Text className="text-slate-300 text-xs leading-5 mb-4">
            Para desbloquear de forma permanente los puntajes y retroalimentaciones detalladas de tus simulacros, puedes transferir en cualquier momento el valor de <Text className="text-white font-bold">$5.000 COP</Text> a la siguiente cuenta:
          </Text>

          <View className="bg-slate-900 p-4 rounded-xl border border-slate-700 space-y-2">
            <Text className="text-slate-400 text-xs">Banco: <Text className="text-white font-bold">{APP_CONFIG.paymentDetails.bankName}</Text></Text>
            <Text className="text-slate-400 text-xs">Tipo: <Text className="text-white font-bold">{APP_CONFIG.paymentDetails.accountType}</Text></Text>
            <Text className="text-slate-400 text-xs">Número: <Text className="text-amber-400 font-bold text-sm">{APP_CONFIG.paymentDetails.accountNumber}</Text></Text>
            <Text className="text-slate-400 text-xs">Titular: <Text className="text-white font-bold">{APP_CONFIG.paymentDetails.accountHolder}</Text></Text>
            <Text className="text-slate-400 text-xs">NIT: <Text className="text-white font-bold">{APP_CONFIG.paymentDetails.nitHolder}</Text></Text>
          </View>
        </View>

        {/* Conexión VPS Easypanel */}
        <View className="bg-slate-800 rounded-2xl p-5 mb-6 border border-slate-700">
          <Text className="text-amber-400 font-bold text-base mb-2">
            🌐 Servidor Backend (Easypanel VPS)
          </Text>
          <Text className="text-slate-300 text-xs leading-5 mb-3">
            Las preguntas, banco de ítems y validaciones de pagos se sincronizan de forma segura con tu infraestructura en la nube.
          </Text>
          <View className="bg-slate-900 p-3 rounded-xl border border-slate-700">
            <Text className="text-slate-400 text-xs">URL Base: <Text className="text-slate-300 font-mono text-xs">{APP_CONFIG.apiBaseUrl}</Text></Text>
          </View>
        </View>

        <View className="items-center py-4">
          <Text className="text-slate-500 text-xs">
            {APP_CONFIG.appName} v{APP_CONFIG.version} • Todos los derechos reservados
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
