import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormCliente } from '@/components/gestor/form-cliente';
import { Pagina } from '@/components/gestor/pagina';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { CampoBusca } from '@/components/ui/campo-busca';
import { Selo } from '@/components/ui/selo';
import { Tabela, type Coluna } from '@/components/ui/tabela';
import { AbasConfig } from '@/components/gestor/abas-config';
import { Cores, Espaco } from '@/constants/tema';
import { useCarregar } from '@/hooks/use-carregar';
import { listarClientes, type Cliente } from '@/services/clientes.service';
import { listarFormasRecebimento } from '@/services/formas-recebimento.service';
import { formatarDocumento, soDigitos } from '@/utils/cpf';
import { formatarTelefone } from '@/utils/formato';

// Clientes (embarcadores). Cadastro simples: a viagem também aceita só o nome digitado,
// para o frete avulso (ex.: uma mudança) que não vale cadastrar.
async function carregarTela() {
  const [clientes, formas] = await Promise.all([listarClientes(), listarFormasRecebimento()]);
  return { clientes, formas };
}

export default function Clientes() {
  const { dados: tela, erro, recarregar } = useCarregar(carregarTela);
  const dados = tela?.clientes;
  // undefined = só a lista; null = novo cliente; Cliente = editando
  const [editando, setEditando] = useState<Cliente | null | undefined>(undefined);
  const [busca, setBusca] = useState('');

  // vindo de outra tela (ex.: Receber) com ?cliente=id: abre a ficha dele uma vez
  const { cliente: clienteDoLink } = useLocalSearchParams<{ cliente?: string }>();
  const [linkAberto, setLinkAberto] = useState<string | null>(null);
  if (dados && clienteDoLink && linkAberto !== clienteDoLink) {
    setLinkAberto(clienteDoLink);
    const c = dados.find((x) => x.id === clienteDoLink);
    if (c) setEditando(c);
  }

  const termo = busca.trim().toLowerCase();
  const digitosBusca = soDigitos(busca);
  const visiveis = (dados ?? []).filter(
    (c) =>
      !termo ||
      [c.nome, c.cidade ?? ''].join(' ').toLowerCase().includes(termo) ||
      (digitosBusca.length >= 3 && (c.documento ?? '').includes(digitosBusca)),
  );

  const colunas: Coluna<Cliente>[] = [
    { titulo: 'Nome', flex: 2, celula: (c) => c.nome },
    { titulo: 'CPF / CNPJ', flex: 1.15, celula: (c) => (c.documento ? formatarDocumento(c.documento) : '—') },
    { titulo: 'Telefone', celula: (c) => (c.telefone ? formatarTelefone(c.telefone) : '—') },
    { titulo: 'Cidade', celula: (c) => c.cidade ?? '—' },
    {
      titulo: 'Recebimento',
      flex: 2,
      celula: (c) => tela?.formas.find((f) => f.id === c.forma_recebimento_id)?.nome ?? '—',
    },
    {
      titulo: 'Situação',
      flex: 0.7,
      celula: (c) => (c.ativo ? <Selo tipo="sucesso">Ativo</Selo> : <Selo tipo="neutro">Inativo</Selo>),
    },
  ];

  return (
    <Pagina
      titulo="Clientes"
      topo={<AbasConfig />}
      acao={
        <View style={styles.acoes}>
          <CampoBusca valor={busca} onChange={setBusca} placeholder="Nome, cidade ou CPF/CNPJ" />
          <Botao titulo="+ Novo cliente" compacto onPress={() => setEditando(null)} desativado={!dados} />
        </View>
      }>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      {dados ? (
        <Tabela
          aoTocar={setEditando}
          colunas={colunas}
          itens={visiveis}
          chave={(c) => c.id}
          vazio={dados.length === 0 ? 'Nenhum cliente cadastrado ainda.' : 'Nenhum cliente encontrado.'}
          larguraMinima={980}
        />
      ) : erro ? null : (
        <ActivityIndicator color={Cores.primaria} />
      )}
      {editando !== undefined && tela ? (
        <FormCliente
          cliente={editando}
          formas={tela.formas}
          aoRecarregarFormas={recarregar}
          aoFechar={(salvo) => {
            setEditando(undefined);
            if (salvo) recarregar();
          }}
        />
      ) : null}
    </Pagina>
  );
}

const styles = StyleSheet.create({
  acoes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Espaco.sm,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
});
