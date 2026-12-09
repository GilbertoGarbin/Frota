import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter, type Href } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Cores, Espaco } from '@/constants/tema';

type Props = PropsWithChildren<{
  titulo: string;
  subtitulo?: string;
  /** botão de ação principal, à direita do título */
  acao?: ReactNode;
  /** formulários ficam numa coluna estreita; listas usam a largura toda */
  estreita?: boolean;
  /** formulário grande com campos lado a lado (LinhaForm) */
  media?: boolean;
  /** subtítulo na mesma linha do título (quebra para baixo se não couber) */
  subtituloAoLado?: boolean;
  /** link "← nome" acima do título, para voltar à tela de origem (ex.: os cards de Configurações) */
  voltar?: { rotulo: string; rota: Href };
}>;

/** Área de conteúdo de uma tela do painel do gestor (ao lado do menu). */
export function Pagina({ titulo, subtitulo, acao, estreita, media, subtituloAoLado, voltar, children }: Props) {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={styles.rolagem} keyboardShouldPersistTaps="handled">
      <View style={[styles.conteudo, estreita && styles.estreita, media && styles.media]}>
        {voltar ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.navigate(voltar.rota)}
            hitSlop={8}
            style={({ hovered }) => [styles.voltar, hovered && styles.voltarHover]}>
            <MaterialCommunityIcons name="arrow-left" size={16} color={Cores.primaria} />
            <Text style={styles.voltarTexto}>{voltar.rotulo}</Text>
          </Pressable>
        ) : null}
        <View style={styles.cabecalho}>
          <View style={[styles.titulos, subtituloAoLado && styles.titulosLado]}>
            <Text accessibilityRole="header" style={styles.titulo}>
              {titulo}
            </Text>
            {subtitulo ? <Text style={styles.subtitulo}>{subtitulo}</Text> : null}
          </View>
          {acao}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rolagem: { flexGrow: 1, padding: Espaco.xl },
  conteudo: { width: '100%', maxWidth: 1200, gap: Espaco.lg },
  estreita: { maxWidth: 560 },
  media: { maxWidth: 920 },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.md },
  titulos: { flex: 1, minWidth: 200, gap: 2 },
  titulosLado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: Espaco.md },
  titulo: { fontSize: 24, fontWeight: '700', color: Cores.texto },
  subtitulo: { fontSize: 12, color: Cores.textoSuave },
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginBottom: -Espaco.sm, opacity: 1 },
  voltarHover: { opacity: 0.75 },
  voltarTexto: { fontSize: 13, fontWeight: '600', color: Cores.primaria },
});
