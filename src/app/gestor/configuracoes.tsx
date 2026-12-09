import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Pagina } from '@/components/gestor/pagina';
import { CARDS_CONFIG } from '@/constants/configuracoes';
import { Cores, Espaco, Raio } from '@/constants/tema';
import { useSessao } from '@/context/SessaoContext';

// Configurações: um card por assunto; cada card abre a tela dele (que tem "← Configurações" no topo).
export default function Configuracoes() {
  const router = useRouter();
  const { acesso } = useSessao();
  const admin = acesso?.papel === 'admin';
  const cards = CARDS_CONFIG.filter((c) => admin || !c.admin);

  return (
    <Pagina titulo="Configurações" subtitulo="Cadastros e padrões da transportadora">
      <View style={styles.grade}>
        {cards.map((c) => (
          <Pressable
            key={c.titulo}
            accessibilityRole="link"
            accessibilityLabel={`${c.titulo}. ${c.descricao}`}
            onPress={() => router.navigate(c.rota)}
            style={({ hovered, pressed }) => [styles.card, (hovered || pressed) && styles.cardHover]}>
            {({ hovered, pressed }) => (
              <>
                <View style={styles.icone}>
                  <MaterialCommunityIcons name={c.icone} size={20} color={Cores.primaria} />
                </View>
                <Text style={styles.titulo}>{c.titulo}</Text>
                <Text style={styles.descricao}>{c.descricao}</Text>
                <Text style={[styles.abrir, (hovered || pressed) && styles.abrirHover]}>Abrir →</Text>
              </>
            )}
          </Pressable>
        ))}
      </View>
    </Pagina>
  );
}

const styles = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: Espaco.lg },
  card: {
    flexGrow: 1,
    flexBasis: 260,
    maxWidth: 360,
    minHeight: 170,
    gap: Espaco.sm,
    padding: Espaco.xl,
    borderRadius: Raio.md,
    borderWidth: 1,
    borderColor: Cores.borda,
    backgroundColor: Cores.branco,
  },
  cardHover: { borderColor: Cores.primaria },
  icone: {
    width: 40,
    height: 40,
    borderRadius: Raio.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Cores.chipClaro,
    marginBottom: Espaco.xs,
  },
  titulo: { fontSize: 16, fontWeight: '700', color: Cores.texto },
  descricao: { flex: 1, fontSize: 13, lineHeight: 19, color: Cores.textoSuave },
  abrir: { fontSize: 13, fontWeight: '700', color: Cores.primaria, marginTop: Espaco.sm },
  abrirHover: { textDecorationLine: 'underline' },
});
