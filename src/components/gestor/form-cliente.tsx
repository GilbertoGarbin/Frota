import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormFormaRecebimento } from '@/components/gestor/forma-recebimento';
import { Botao } from '@/components/ui/botao';
import { BotaoIcone } from '@/components/ui/botao-icone';
import { Campo } from '@/components/ui/campo';
import { CampoSugestao } from '@/components/ui/campo-sugestao';
import { Janela } from '@/components/ui/janela';
import { LinhaForm } from '@/components/ui/linha-form';
import { Mensagem, type ConteudoMensagem } from '@/components/ui/mensagem';
import { Segmentado } from '@/components/ui/segmentado';
import { Seletor } from '@/components/ui/seletor';
import { Cores, Espaco } from '@/constants/tema';
import { useSugestoesCidade } from '@/hooks/use-sugestoes-cidade';
import { salvarCliente, type Cliente } from '@/services/clientes.service';
import { descreverParcelas, type FormaRecebimento } from '@/services/formas-recebimento.service';
import { formatarDocumento, soDigitos } from '@/utils/cpf';
import { mensagemDeErro } from '@/utils/erros';
import { formatarTelefone } from '@/utils/formato';

const SITUACAO = [
  { valor: 'ativo', rotulo: 'Ativo' },
  { valor: 'inativo', rotulo: 'Inativo' },
] as const;

type Props = {
  cliente: Cliente | null;
  /** cadastro aberto a partir da viagem: já vem com o nome que foi digitado lá */
  nomeInicial?: string;
  formas: FormaRecebimento[];
  aoRecarregarFormas: () => void;
  /** cliente gravado, ou null se cancelou */
  aoFechar: (salvo: Cliente | null) => void;
};

const SEM_FORMA = 'nenhuma';

/** Janela de cadastro/edição de cliente (tela Clientes e o "+" do cliente na viagem). */
export function FormCliente({ cliente, nomeInicial, formas, aoRecarregarFormas, aoFechar }: Props) {
  const [nome, setNome] = useState(cliente?.nome ?? nomeInicial ?? '');
  const [documento, setDocumento] = useState(formatarDocumento(cliente?.documento ?? ''));
  const [telefone, setTelefone] = useState(formatarTelefone(cliente?.telefone ?? ''));
  const [cidade, setCidade] = useState(cliente?.cidade ?? '');
  const sugestoesCidade = useSugestoesCidade();
  const [situacao, setSituacao] = useState<'ativo' | 'inativo'>(cliente && !cliente.ativo ? 'inativo' : 'ativo');
  const [formaId, setFormaId] = useState(cliente?.forma_recebimento_id ?? SEM_FORMA);
  const [criandoForma, setCriandoForma] = useState(false);
  // forma criada agora ainda não está na lista recebida: mostra pelo nome provisório
  const [formasExtras, setFormasExtras] = useState<{ valor: string; rotulo: string }[]>([]);
  const opcoesForma = [
    { valor: SEM_FORMA, rotulo: 'Não definida' },
    ...formas.filter((f) => f.ativo || f.id === cliente?.forma_recebimento_id).map((f) => ({ valor: f.id, rotulo: f.nome })),
    ...formasExtras.filter((e) => !formas.some((f) => f.id === e.valor)),
  ];
  const formaEscolhida = formas.find((f) => f.id === formaId);
  const [mensagem, setMensagem] = useState<ConteudoMensagem | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (!nome.trim()) return setMensagem({ titulo: 'Preencha os campos obrigatórios', itens: ['Nome'] });
    const doc = soDigitos(documento);
    if (doc && doc.length !== 11 && doc.length !== 14) {
      return setMensagem({ titulo: 'Confira o cadastro', texto: 'CPF tem 11 números e CNPJ tem 14.' });
    }
    setSalvando(true);
    try {
      const salvo = await salvarCliente(cliente?.id ?? null, {
        nome: nome.trim(),
        documento: doc || null,
        telefone: soDigitos(telefone) || null,
        cidade: cidade.trim() || null,
        ativo: situacao === 'ativo',
        forma_recebimento_id: formaId === SEM_FORMA ? null : formaId,
      });
      aoFechar(salvo);
    } catch (e) {
      setMensagem({ titulo: 'Não foi possível salvar', texto: mensagemDeErro(e) });
      setSalvando(false);
    }
  }

  return (
    <Janela visivel titulo={cliente ? 'Editar cliente' : 'Novo cliente'} aoFechar={() => aoFechar(null)}>
      <Mensagem mensagem={mensagem} aoFechar={() => setMensagem(null)} />
      <LinhaForm minimo={240}>
        <Campo rotulo="Nome *" value={nome} onChangeText={setNome} placeholder="Ex.: Cooperativa Agrícola" />
        <Campo
          rotulo="CPF ou CNPJ"
          value={documento}
          onChangeText={(t) => setDocumento(formatarDocumento(t))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={18}
        />
      </LinhaForm>
      <LinhaForm minimo={240}>
        <Campo
          rotulo="Telefone"
          value={telefone}
          onChangeText={(t) => setTelefone(formatarTelefone(t))}
          keyboardType="phone-pad"
          inputMode="tel"
          placeholder="(00) 00000-0000"
          maxLength={15}
        />
        <CampoSugestao
          rotulo="Cidade"
          valor={cidade}
          onChangeText={setCidade}
          onEscolher={(item) => setCidade(item.titulo)}
          itens={sugestoesCidade}
          minimoLetras={2}
          placeholder="Ex.: Pato Branco/PR"
        />
      </LinhaForm>
      <View style={styles.formaLinha}>
        <View style={styles.formaCampo}>
          <Seletor
            rotulo="Forma de recebimento"
            opcoes={opcoesForma}
            valor={formaId}
            onChange={setFormaId}
            ajuda={formaEscolhida ? descreverParcelas(formaEscolhida.parcelas) : 'Vem marcada nas viagens deste cliente.'}
          />
        </View>
        <View style={styles.formaMais}>
          <BotaoIcone icone="plus" rotulo="Cadastrar forma de recebimento" onPress={() => setCriandoForma(true)} />
        </View>
      </View>
      {cliente ? <Segmentado rotulo="Situação" opcoes={SITUACAO} valor={situacao} onChange={setSituacao} /> : null}
      <Text style={styles.nota}>Cliente inativo não aparece na lista ao criar viagem.</Text>
      <View style={styles.botoes}>
        <Botao titulo="Salvar" onPress={salvar} carregando={salvando} />
        <Botao titulo="Cancelar" variante="link" onPress={() => aoFechar(null)} />
      </View>
      {criandoForma ? (
        <FormFormaRecebimento
          forma={null}
          aoFechar={(id) => {
            setCriandoForma(false);
            if (id) {
              setFormasExtras((l) => [...l, { valor: id, rotulo: 'Forma nova' }]);
              setFormaId(id);
              aoRecarregarFormas();
            }
          }}
        />
      ) : null}
    </Janela>
  );
}

const styles = StyleSheet.create({
  botoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Espaco.md },
  nota: { fontSize: 11, color: Cores.textoSuave },
  formaLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: Espaco.sm },
  formaCampo: { flex: 1, minWidth: 0 },
  formaMais: { paddingTop: 22 },
});
