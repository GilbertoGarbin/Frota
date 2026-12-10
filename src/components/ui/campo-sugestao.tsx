import { useEffect, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
  type ViewStyle,
} from 'react-native';

import { Campo } from '@/components/ui/campo';
import { Portal } from '@/components/ui/portal';
import { Cores, Espaco, Raio } from '@/constants/tema';

export type ItemSugestao = {
  /** identifica o item (id do cadastro, ou o próprio texto) */
  chave: string;
  /** texto que vai para o campo ao escolher */
  titulo: string;
  /** linha cinza ao lado do título (ex.: a cidade do cliente) */
  detalhe?: string | null;
};

type Props = {
  rotulo: string;
  valor: string;
  /** cada letra digitada (texto livre continua valendo) */
  onChangeText: (texto: string) => void;
  /** item escolhido na lista (clique, ou setas + Enter) */
  onEscolher: (item: ItemSugestao) => void;
  itens: readonly ItemSugestao[];
  placeholder?: string;
  ajuda?: string;
  /** letras digitadas antes de a lista aparecer (0 = já ao clicar no campo) */
  minimoLetras?: number;
  /** quantas sugestões mostrar */
  maximo?: number;
  editable?: boolean;
  ref?: Ref<TextInput>;
  /** campo que recebe o cursor depois de escolher um item da lista */
  proximo?: RefObject<TextInput | null>;
};

const WEB = Platform.OS === 'web';

/** Sem acento e minúsculo, para "sao paulo" achar "São Paulo". */
export const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/**
 * Campo de texto que sugere itens enquanto a pessoa digita: ↑ ↓ andam pela lista, Enter escolhe,
 * Esc fecha. Quem digita algo que não está na lista fica com o texto livre.
 */
export function CampoSugestao({
  rotulo,
  valor,
  onChangeText,
  onEscolher,
  itens,
  placeholder,
  ajuda,
  minimoLetras = 0,
  maximo = 8,
  editable = true,
  ref,
  proximo,
}: Props) {
  const [aberto, setAberto] = useState(false);
  // item marcado pelas setas; -1 = nenhum (Enter mantém o texto digitado)
  const [marcado, setMarcado] = useState(-1);
  // web: a lista é desenhada por cima da página, na posição do campo (medida na tela)
  const grupoRef = useRef<View>(null);
  const fechamento = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [posicao, setPosicao] = useState<{ x: number; y: number; largura: number } | null>(null);

  const sugestoes = useMemo(() => {
    const termo = normalizar(valor);
    if (termo.length < minimoLetras) return [];
    if (!termo) return itens.slice(0, maximo);
    // quem começa com o termo vem antes de quem só contém
    const comeca: ItemSugestao[] = [];
    const contem: ItemSugestao[] = [];
    for (const item of itens) {
      const nome = normalizar(item.titulo);
      if (nome.startsWith(termo)) comeca.push(item);
      else if (nome.includes(termo)) contem.push(item);
      if (comeca.length >= maximo) break;
    }
    return [...comeca, ...contem].slice(0, maximo);
  }, [valor, itens, minimoLetras, maximo]);

  // já escolhido (texto igual ao único item da lista): não fica abrindo à toa
  const soOEscolhido = sugestoes.length === 1 && normalizar(sugestoes[0].titulo) === normalizar(valor);
  const mostrar = aberto && sugestoes.length > 0 && !soOEscolhido;

  // web: mede onde o campo está e acompanha a rolagem da página enquanto a lista está aberta
  useEffect(() => {
    if (!WEB || !mostrar) return;
    const medir = () =>
      grupoRef.current?.measureInWindow((x, y, largura, altura) => setPosicao({ x, y: y + altura, largura }));
    medir();
    window.addEventListener('scroll', medir, true);
    window.addEventListener('resize', medir);
    return () => {
      window.removeEventListener('scroll', medir, true);
      window.removeEventListener('resize', medir);
    };
  }, [mostrar, valor]);

  function escolher(item: ItemSugestao) {
    if (fechamento.current) clearTimeout(fechamento.current);
    onEscolher(item);
    setAberto(false);
    setMarcado(-1);
    // pula para o próximo campo (depois que este terminar de fechar a lista)
    if (proximo) setTimeout(() => proximo.current?.focus(), 0);
  }

  function aoTeclar(e: NativeSyntheticEvent<TextInputKeyPressEventData>) {
    const tecla = e.nativeEvent.key;
    if (tecla === 'ArrowDown' || tecla === 'ArrowUp') {
      e.preventDefault();
      if (!mostrar) {
        setAberto(true);
        setMarcado(0);
        return;
      }
      const passo = tecla === 'ArrowDown' ? 1 : -1;
      setMarcado((m) => Math.max(-1, Math.min(sugestoes.length - 1, m + passo)));
    } else if (tecla === 'Enter') {
      if (mostrar && marcado >= 0 && sugestoes[marcado]) {
        e.preventDefault();
        escolher(sugestoes[marcado]);
      } else setAberto(false);
    } else if (tecla === 'Escape' || tecla === 'Tab') {
      setAberto(false);
      setMarcado(-1);
    }
  }

  return (
    <View ref={grupoRef} style={[styles.grupo, mostrar && styles.grupoAberto]}>
      <Campo
        ref={ref}
        rotulo={rotulo}
        ajuda={ajuda}
        value={valor}
        placeholder={placeholder}
        editable={editable}
        autoComplete="off"
        autoCorrect={false}
        onChangeText={(t) => {
          onChangeText(t);
          setAberto(true);
          setMarcado(-1);
        }}
        onFocus={() => {
          if (fechamento.current) clearTimeout(fechamento.current);
          setAberto(true);
        }}
        // fecha um pouco depois de sair do campo: o clique numa sugestão tira o foco do campo
        // antes de chegar ao item, e a lista não pode sumir antes disso
        onBlur={() => {
          fechamento.current = setTimeout(() => {
            setAberto(false);
            setMarcado(-1);
          }, 200);
        }}
        onKeyPress={aoTeclar}
      />
      {mostrar && (!WEB || posicao) ? (
        <Portal>
          <View
            style={[
              styles.lista,
              WEB && posicao
                ? // position fixed existe só na web (fora dos tipos do React Native)
                  ({ position: 'fixed', top: posicao.y, left: posicao.x, width: posicao.largura, zIndex: 100000 } as unknown as ViewStyle)
                : null,
            ]}
            accessibilityRole="list">
            {sugestoes.map((item, i) => (
              <Pressable
                key={item.chave}
                accessibilityRole="button"
                onPress={() => escolher(item)}
                onHoverIn={() => setMarcado(i)}
                style={[styles.item, i === marcado && styles.itemMarcado]}>
                <Text style={[styles.titulo, i === marcado && styles.tituloMarcado]} numberOfLines={1}>
                  {item.titulo}
                </Text>
                {item.detalhe ? (
                  <Text style={styles.detalhe} numberOfLines={1}>
                    {item.detalhe}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        </Portal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { position: 'relative' },
  // a lista fica por cima dos campos de baixo
  grupoAberto: { zIndex: 30 },
  lista: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 4,
    paddingVertical: Espaco.xs,
    borderWidth: 1,
    borderColor: Cores.borda,
    borderRadius: Raio.sm,
    backgroundColor: Cores.branco,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Espaco.sm,
    minHeight: 36,
    paddingHorizontal: Espaco.md,
    paddingVertical: Espaco.sm,
  },
  itemMarcado: { backgroundColor: Cores.chipClaro },
  titulo: { flexShrink: 1, fontSize: 14, color: Cores.texto },
  tituloMarcado: { color: Cores.primariaEscura, fontWeight: '600' },
  detalhe: { flexShrink: 1, fontSize: 12, color: Cores.textoSuave },
});
