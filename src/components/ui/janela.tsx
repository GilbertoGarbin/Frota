import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FormularioCompacto } from '@/components/ui/campo';
import { Cores, Espaco, Raio } from '@/constants/tema';

type Props = {
  visivel: boolean;
  titulo: string;
  subtitulo?: string;
  aoFechar: () => void;
  /** largura máxima (padrão 680, a dos formulários); listas usam mais */
  largura?: number;
  children: ReactNode;
};

/**
 * Janela por cima da tela para formulários de lançamento (como o "+" do FLUXO): fundo
 * escurecido, título com botão de fechar e conteúdo rolável. No celular ocupa quase a tela toda.
 */
export function Janela({ visivel, titulo, subtitulo, aoFechar, largura, children }: Props) {
  const conteudoRef = useRef<View>(null);
  // web: ao abrir, o cursor já vai para o primeiro campo — só quando o primeiro campo é de digitar
  // (não pula uma lista de escolha nem botões de opção, nem foca campo travado). No celular não:
  // o teclado abriria sozinho por cima da tela.
  useEffect(() => {
    if (!visivel || Platform.OS !== 'web') return;
    const espera = setTimeout(() => {
      const raiz = conteudoRef.current as unknown as HTMLElement | null;
      // a pessoa já clicou num campo da janela: não tira o cursor de lá
      const atual = document.activeElement;
      if (raiz && atual && raiz.contains(atual) && (atual instanceof HTMLInputElement || atual instanceof HTMLTextAreaElement)) return;
      const primeiro = raiz?.querySelector('input, textarea, [data-testid="seletor"], [role="radio"]');
      if (primeiro instanceof HTMLInputElement || primeiro instanceof HTMLTextAreaElement) {
        if (!primeiro.readOnly && !primeiro.disabled) primeiro.focus();
      }
    }, 80);
    return () => clearTimeout(espera);
  }, [visivel]);
  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={aoFechar}>
      <KeyboardAvoidingView style={styles.fundo} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.janela, largura ? { maxWidth: largura } : null]}>
          <View style={styles.cabecalho}>
            <View style={styles.titulos}>
              <Text accessibilityRole="header" style={styles.titulo}>
                {titulo}
              </Text>
              {subtitulo ? <Text style={styles.subtitulo}>{subtitulo}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={aoFechar} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={24} color={Cores.textoSuave} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.conteudo} keyboardShouldPersistTaps="handled">
            {/* toda janela de cadastro usa campos compactos (explicações no ⓘ) */}
            <View ref={conteudoRef} style={styles.miolo}>
              <FormularioCompacto>{children}</FormularioCompacto>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Espaco.md,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  janela: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '92%',
    borderRadius: Raio.md,
    backgroundColor: Cores.branco,
    overflow: 'hidden',
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Espaco.md,
    paddingHorizontal: Espaco.xl,
    paddingVertical: Espaco.lg,
    borderBottomWidth: 1,
    borderBottomColor: Cores.borda,
  },
  titulos: { flex: 1, gap: 2 },
  titulo: { fontSize: 18, fontWeight: '700', color: Cores.texto },
  subtitulo: { fontSize: 13, color: Cores.textoSuave },
  conteudo: { gap: Espaco.md, padding: Espaco.xl },
  miolo: { gap: Espaco.md },
});
