import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CARDS_CONFIG } from '@/constants/configuracoes';
import { Cores, Espaco } from '@/constants/tema';
import { useSessao } from '@/context/SessaoContext';

/**
 * Faixa no topo das telas abertas pelos cards de Configurações: "← Configurações" volta aos cards e
 * as abas levam direto às outras telas, sem voltar. Uso: `<Pagina topo={<AbasConfig />}>`.
 */
export function AbasConfig() {
  const router = useRouter();
  const caminho = usePathname();
  const { acesso } = useSessao();
  const admin = acesso?.papel === 'admin';
  const abas = CARDS_CONFIG.filter((c) => admin || !c.admin);

  return (
    <View style={styles.faixa}>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.navigate('/gestor/configuracoes')}
        hitSlop={8}
        style={({ hovered }) => [styles.voltar, hovered && styles.voltarHover]}>
        <MaterialCommunityIcons name="arrow-left" size={16} color={Cores.primaria} />
        <Text style={styles.voltarTexto}>Configurações</Text>
      </Pressable>
      <View style={styles.divisor} />
      {abas.map((c) => {
        const ativa = c.rota === caminho;
        return (
          <Pressable
            key={c.titulo}
            accessibilityRole="link"
            accessibilityState={{ selected: ativa }}
            onPress={() => {
              if (!ativa) router.navigate(c.rota);
            }}
            style={({ hovered }) => [styles.aba, hovered && !ativa && styles.abaHover, ativa && styles.abaAtiva]}>
            <MaterialCommunityIcons name={c.icone} size={16} color={ativa ? Cores.primaria : Cores.textoSuave} />
            <Text style={[styles.abaTexto, ativa && styles.abaTextoAtiva]}>{c.titulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  faixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.sm },
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34, paddingRight: Espaco.xs },
  voltarHover: { opacity: 0.75 },
  voltarTexto: { fontSize: 13, fontWeight: '600', color: Cores.primaria },
  divisor: { width: 1, height: 20, backgroundColor: Cores.borda, marginHorizontal: Espaco.xs },
  aba: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingHorizontal: Espaco.md,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Cores.borda,
    backgroundColor: Cores.branco,
  },
  abaHover: { borderColor: Cores.primaria },
  abaAtiva: { backgroundColor: Cores.chipClaro, borderColor: Cores.primaria },
  abaTexto: { fontSize: 13, color: Cores.texto },
  abaTextoAtiva: { fontWeight: '700', color: Cores.primariaEscura },
});
