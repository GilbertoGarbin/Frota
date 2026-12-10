export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      abastecimentos: {
        Row: {
          atualizado_em: string
          chave_pix: string | null
          combustivel: string
          comprovante_path: string | null
          criado_em: string
          criado_por: string | null
          data: string
          forma_pagamento: string
          id: string
          km: number
          litros: number
          posto: string | null
          preco_litro: number
          tanque_cheio: boolean
          tenant_id: string
          total: number | null
          veiculo_id: string
          vencimento: string | null
          viagem_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          chave_pix?: string | null
          combustivel?: string
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          forma_pagamento: string
          id?: string
          km: number
          litros: number
          posto?: string | null
          preco_litro: number
          tanque_cheio?: boolean
          tenant_id?: string
          total?: never
          veiculo_id: string
          vencimento?: string | null
          viagem_id?: string | null
        }
        Update: {
          atualizado_em?: string
          chave_pix?: string | null
          combustivel?: string
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          forma_pagamento?: string
          id?: string
          km?: number
          litros?: number
          posto?: string | null
          preco_litro?: number
          tanque_cheio?: boolean
          tenant_id?: string
          total?: never
          veiculo_id?: string
          vencimento?: string | null
          viagem_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "abastecimentos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abastecimentos_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "abastecimentos_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      ativacoes_motorista: {
        Row: {
          codigo_hash: string
          criado_em: string
          expira_em: string
          motorista_id: string
          tenant_id: string
          tentativas: number
        }
        ComputedFields: never
        Insert: {
          codigo_hash: string
          criado_em?: string
          expira_em: string
          motorista_id: string
          tenant_id: string
          tentativas?: number
        }
        Update: {
          codigo_hash?: string
          criado_em?: string
          expira_em?: string
          motorista_id?: string
          tenant_id?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "ativacoes_motorista_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ativacoes_motorista_tenant_id_motorista_id_fkey"
            columns: ["tenant_id", "motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      clientes: {
        Row: {
          ativo: boolean
          atualizado_em: string
          cidade: string | null
          criado_em: string
          criado_por: string | null
          documento: string | null
          forma_recebimento_id: string | null
          id: string
          nome: string
          telefone: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          cidade?: string | null
          criado_em?: string
          criado_por?: string | null
          documento?: string | null
          forma_recebimento_id?: string | null
          id?: string
          nome: string
          telefone?: string | null
          tenant_id?: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          cidade?: string | null
          criado_em?: string
          criado_por?: string | null
          documento?: string | null
          forma_recebimento_id?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_forma_recebimento_fk"
            columns: ["tenant_id", "forma_recebimento_id"]
            isOneToOne: false
            referencedRelation: "formas_recebimento"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "clientes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      complementos: {
        Row: {
          atualizado_em: string
          cliente_carga_adicional: string | null
          comprovante_path: string | null
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string | null
          id: string
          local_coleta: string | null
          local_entrega: string | null
          origem_lancamento: string
          peso_volume: string | null
          tenant_id: string
          tipo: string
          valor: number
          viagem_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cliente_carga_adicional?: string | null
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          id?: string
          local_coleta?: string | null
          local_entrega?: string | null
          origem_lancamento: string
          peso_volume?: string | null
          tenant_id?: string
          tipo: string
          valor: number
          viagem_id: string
        }
        Update: {
          atualizado_em?: string
          cliente_carga_adicional?: string | null
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          id?: string
          local_coleta?: string | null
          local_entrega?: string | null
          origem_lancamento?: string
          peso_volume?: string | null
          tenant_id?: string
          tipo?: string
          valor?: number
          viagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "complementos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complementos_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      custo_geral_fora: {
        Row: {
          criado_em: string
          custo_fixo_id: string
          fim: string | null
          id: string
          inicio: string
          tenant_id: string
          veiculo_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          custo_fixo_id: string
          fim?: string | null
          id?: string
          inicio: string
          tenant_id?: string
          veiculo_id: string
        }
        Update: {
          criado_em?: string
          custo_fixo_id?: string
          fim?: string | null
          id?: string
          inicio?: string
          tenant_id?: string
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custo_geral_fora_custo_fk"
            columns: ["tenant_id", "custo_fixo_id"]
            isOneToOne: false
            referencedRelation: "custos_fixos"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "custo_geral_fora_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custo_geral_fora_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      custos_fixos: {
        Row: {
          atualizado_em: string
          categoria: string | null
          criado_em: string
          criado_por: string | null
          descricao: string
          fim: string | null
          id: string
          inicio: string
          periodicidade: string
          tenant_id: string
          valor_anual: number | null
          valor_mensal: number
          veiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          categoria?: string | null
          criado_em?: string
          criado_por?: string | null
          descricao: string
          fim?: string | null
          id?: string
          inicio?: string
          periodicidade?: string
          tenant_id?: string
          valor_anual?: number | null
          valor_mensal: number
          veiculo_id?: string | null
        }
        Update: {
          atualizado_em?: string
          categoria?: string | null
          criado_em?: string
          criado_por?: string | null
          descricao?: string
          fim?: string | null
          id?: string
          inicio?: string
          periodicidade?: string
          tenant_id?: string
          valor_anual?: number | null
          valor_mensal?: number
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "custos_fixos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custos_fixos_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      despesas: {
        Row: {
          atualizado_em: string
          categoria: string
          chave_pix: string | null
          comprovante_path: string | null
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string | null
          forma_pagamento: string
          id: string
          local: string | null
          observacoes: string | null
          tenant_id: string
          valor: number
          vencimento: string | null
          viagem_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          categoria: string
          chave_pix?: string | null
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          forma_pagamento: string
          id?: string
          local?: string | null
          observacoes?: string | null
          tenant_id?: string
          valor: number
          vencimento?: string | null
          viagem_id: string
        }
        Update: {
          atualizado_em?: string
          categoria?: string
          chave_pix?: string | null
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          forma_pagamento?: string
          id?: string
          local?: string | null
          observacoes?: string | null
          tenant_id?: string
          valor?: number
          vencimento?: string | null
          viagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "despesas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      documentos: {
        Row: {
          arquivo_path: string
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          enviado_em: string
          id: string
          tenant_id: string
          tipo: string
          viagem_id: string
        }
        ComputedFields: never
        Insert: {
          arquivo_path: string
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          enviado_em?: string
          id?: string
          tenant_id?: string
          tipo: string
          viagem_id: string
        }
        Update: {
          arquivo_path?: string
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          enviado_em?: string
          id?: string
          tenant_id?: string
          tipo?: string
          viagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      formas_recebimento: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          id: string
          nome: string
          parcelas: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome: string
          parcelas: NonNullable<Json>
          tenant_id?: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string
          parcelas?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "formas_recebimento_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      janelas_consumo: {
        Row: {
          abastecimento_fechamento_id: string
          consumo_km_por_litro: number
          custo_total: number
          fechada_em: string
          id: string
          km_fim: number
          km_inicio: number
          litros: number
          rateada: boolean
          tenant_id: string
          veiculo_id: string
        }
        ComputedFields: never
        Insert: {
          abastecimento_fechamento_id: string
          consumo_km_por_litro: number
          custo_total: number
          fechada_em: string
          id?: string
          km_fim: number
          km_inicio: number
          litros: number
          rateada: boolean
          tenant_id: string
          veiculo_id: string
        }
        Update: {
          abastecimento_fechamento_id?: string
          consumo_km_por_litro?: number
          custo_total?: number
          fechada_em?: string
          id?: string
          km_fim?: number
          km_inicio?: number
          litros?: number
          rateada?: boolean
          tenant_id?: string
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "janelas_consumo_abastecimento_fechamento_id_fkey"
            columns: ["abastecimento_fechamento_id"]
            isOneToOne: true
            referencedRelation: "abastecimentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "janelas_consumo_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "janelas_consumo_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      manutencoes: {
        Row: {
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string | null
          id: string
          km: number | null
          km_proxima: number | null
          nota_fiscal_path: string | null
          oficina: string | null
          pago: boolean
          proxima_em_km: number | null
          tenant_id: string
          tipo: string
          valor: number
          veiculo_id: string
          viagem_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          id?: string
          km?: number | null
          km_proxima?: never
          nota_fiscal_path?: string | null
          oficina?: string | null
          pago?: boolean
          proxima_em_km?: number | null
          tenant_id?: string
          tipo: string
          valor?: number
          veiculo_id: string
          viagem_id?: string | null
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          id?: string
          km?: number | null
          km_proxima?: never
          nota_fiscal_path?: string | null
          oficina?: string | null
          pago?: boolean
          proxima_em_km?: number | null
          tenant_id?: string
          tipo?: string
          valor?: number
          veiculo_id?: string
          viagem_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "manutencoes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manutencoes_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "manutencoes_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      motoristas: {
        Row: {
          atualizado_em: string
          cnh_numero: string | null
          cnh_validade: string | null
          comissao_percentual: number
          cpf: string
          criado_em: string
          id: string
          modelo_remuneracao: string
          nome: string
          pode_cadastrar_viagem: boolean
          pode_carga_extra: boolean
          salario_fixo: number | null
          status: string
          telefone: string | null
          tenant_id: string
          veiculo_vinculado_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cnh_numero?: string | null
          cnh_validade?: string | null
          comissao_percentual?: number
          cpf: string
          criado_em?: string
          id?: string
          modelo_remuneracao?: string
          nome: string
          pode_cadastrar_viagem?: boolean
          pode_carga_extra?: boolean
          salario_fixo?: number | null
          status?: string
          telefone?: string | null
          tenant_id?: string
          veiculo_vinculado_id?: string | null
        }
        Update: {
          atualizado_em?: string
          cnh_numero?: string | null
          cnh_validade?: string | null
          comissao_percentual?: number
          cpf?: string
          criado_em?: string
          id?: string
          modelo_remuneracao?: string
          nome?: string
          pode_cadastrar_viagem?: boolean
          pode_carga_extra?: boolean
          salario_fixo?: number | null
          status?: string
          telefone?: string | null
          tenant_id?: string
          veiculo_vinculado_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "motoristas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "motoristas_tenant_id_veiculo_vinculado_id_fkey"
            columns: ["tenant_id", "veiculo_vinculado_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      pagamentos: {
        Row: {
          abastecimento_id: string | null
          atualizado_em: string
          chave_pix: string | null
          criado_em: string
          desconto: number
          descricao: string
          despesa_id: string | null
          favorecido: string | null
          forma: string | null
          id: string
          juros: number
          observacao: string | null
          origem: string
          pago_em: string | null
          tenant_id: string
          valor: number
          valor_final: number | null
          valor_manual: boolean
          vencimento: string | null
          vencimento_manual: boolean
          viagem_id: string | null
        }
        ComputedFields: never
        Insert: {
          abastecimento_id?: string | null
          atualizado_em?: string
          chave_pix?: string | null
          criado_em?: string
          desconto?: number
          descricao: string
          despesa_id?: string | null
          favorecido?: string | null
          forma?: string | null
          id?: string
          juros?: number
          observacao?: string | null
          origem: string
          pago_em?: string | null
          tenant_id: string
          valor: number
          valor_final?: never
          valor_manual?: boolean
          vencimento?: string | null
          vencimento_manual?: boolean
          viagem_id?: string | null
        }
        Update: {
          abastecimento_id?: string | null
          atualizado_em?: string
          chave_pix?: string | null
          criado_em?: string
          desconto?: number
          descricao?: string
          despesa_id?: string | null
          favorecido?: string | null
          forma?: string | null
          id?: string
          juros?: number
          observacao?: string | null
          origem?: string
          pago_em?: string | null
          tenant_id?: string
          valor?: number
          valor_final?: never
          valor_manual?: boolean
          vencimento?: string | null
          vencimento_manual?: boolean
          viagem_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_abastecimento_id_fkey"
            columns: ["abastecimento_id"]
            isOneToOne: false
            referencedRelation: "abastecimentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_despesa_id_fkey"
            columns: ["despesa_id"]
            isOneToOne: false
            referencedRelation: "despesas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      paradas: {
        Row: {
          atualizado_em: string
          avaliacao_estrelas: number | null
          comentario: string | null
          criado_em: string
          criado_por: string | null
          data_hora: string
          id: string
          latitude: number | null
          local_nome: string
          longitude: number | null
          motorista_id: string
          tenant_id: string
          tipo: string
          viagem_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          avaliacao_estrelas?: number | null
          comentario?: string | null
          criado_em?: string
          criado_por?: string | null
          data_hora?: string
          id?: string
          latitude?: number | null
          local_nome: string
          longitude?: number | null
          motorista_id: string
          tenant_id?: string
          tipo: string
          viagem_id: string
        }
        Update: {
          atualizado_em?: string
          avaliacao_estrelas?: number | null
          comentario?: string | null
          criado_em?: string
          criado_por?: string | null
          data_hora?: string
          id?: string
          latitude?: number | null
          local_nome?: string
          longitude?: number | null
          motorista_id?: string
          tenant_id?: string
          tipo?: string
          viagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paradas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paradas_tenant_id_motorista_id_fkey"
            columns: ["tenant_id", "motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "paradas_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      plataforma_admins: {
        Row: {
          criado_em: string
          primeiro_acesso: boolean
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          primeiro_acesso?: boolean
          usuario_id: string
        }
        Update: {
          criado_em?: string
          primeiro_acesso?: boolean
          usuario_id?: string
        }
        Relationships: []
      }
      pneus: {
        Row: {
          atualizado_em: string
          criado_em: string
          eixo: number
          estado: string
          id: string
          km_instalacao: number | null
          lado: string
          marca: string | null
          observacao: string | null
          posicao: string
          tenant_id: string
          veiculo_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          eixo: number
          estado?: string
          id?: string
          km_instalacao?: number | null
          lado: string
          marca?: string | null
          observacao?: string | null
          posicao?: string
          tenant_id?: string
          veiculo_id: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          eixo?: number
          estado?: string
          id?: string
          km_instalacao?: number | null
          lado?: string
          marca?: string | null
          observacao?: string | null
          posicao?: string
          tenant_id?: string
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pneus_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pneus_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      recebimentos: {
        Row: {
          atualizado_em: string
          base: string
          complemento_id: string | null
          criado_em: string
          desconto: number
          descricao: string
          dia_semana: number | null
          dias: number
          id: string
          juros: number
          observacao: string | null
          ordem: number
          origem: string
          percentual: number | null
          recebido_em: string | null
          tenant_id: string
          tipo_dias: string
          valor: number
          valor_final: number | null
          valor_manual: boolean
          vencimento: string | null
          vencimento_manual: boolean
          viagem_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          base?: string
          complemento_id?: string | null
          criado_em?: string
          desconto?: number
          descricao: string
          dia_semana?: number | null
          dias?: number
          id?: string
          juros?: number
          observacao?: string | null
          ordem?: number
          origem: string
          percentual?: number | null
          recebido_em?: string | null
          tenant_id: string
          tipo_dias?: string
          valor: number
          valor_final?: never
          valor_manual?: boolean
          vencimento?: string | null
          vencimento_manual?: boolean
          viagem_id: string
        }
        Update: {
          atualizado_em?: string
          base?: string
          complemento_id?: string | null
          criado_em?: string
          desconto?: number
          descricao?: string
          dia_semana?: number | null
          dias?: number
          id?: string
          juros?: number
          observacao?: string | null
          ordem?: number
          origem?: string
          percentual?: number | null
          recebido_em?: string | null
          tenant_id?: string
          tipo_dias?: string
          valor?: number
          valor_final?: never
          valor_manual?: boolean
          vencimento?: string | null
          vencimento_manual?: boolean
          viagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recebimentos_complemento_id_fkey"
            columns: ["complemento_id"]
            isOneToOne: false
            referencedRelation: "complementos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recebimentos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recebimentos_tenant_id_viagem_id_fkey"
            columns: ["tenant_id", "viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      tenants: {
        Row: {
          assinatura_status: string
          atualizado_em: string
          carencia_dias: number
          criado_em: string
          exige_canhoto: boolean
          id: string
          nome: string
          pago_ate: string | null
          trial_expira_em: string | null
        }
        ComputedFields: never
        Insert: {
          assinatura_status?: string
          atualizado_em?: string
          carencia_dias?: number
          criado_em?: string
          exige_canhoto?: boolean
          id?: string
          nome: string
          pago_ate?: string | null
          trial_expira_em?: string | null
        }
        Update: {
          assinatura_status?: string
          atualizado_em?: string
          carencia_dias?: number
          criado_em?: string
          exige_canhoto?: boolean
          id?: string
          nome?: string
          pago_ate?: string | null
          trial_expira_em?: string | null
        }
        Relationships: []
      }
      usuarios: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          id: string
          motorista_id: string | null
          nome: string | null
          papel: string
          primeiro_acesso: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id: string
          motorista_id?: string | null
          nome?: string | null
          papel: string
          primeiro_acesso?: boolean
          tenant_id: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          motorista_id?: string | null
          nome?: string | null
          papel?: string
          primeiro_acesso?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuarios_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_tenant_id_motorista_id_fkey"
            columns: ["tenant_id", "motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      veiculos: {
        Row: {
          atualizado_em: string
          consumo_informado_em: string | null
          consumo_medio_informado: number | null
          consumo_medio_km_por_litro: number | null
          criado_em: string
          id: string
          km_atual: number
          modelo: string
          placa: string
          preco_medio_referencia_combustivel: number | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          consumo_informado_em?: string | null
          consumo_medio_informado?: number | null
          consumo_medio_km_por_litro?: number | null
          criado_em?: string
          id?: string
          km_atual?: number
          modelo: string
          placa: string
          preco_medio_referencia_combustivel?: number | null
          status?: string
          tenant_id?: string
        }
        Update: {
          atualizado_em?: string
          consumo_informado_em?: string | null
          consumo_medio_informado?: number | null
          consumo_medio_km_por_litro?: number | null
          criado_em?: string
          id?: string
          km_atual?: number
          modelo?: string
          placa?: string
          preco_medio_referencia_combustivel?: number | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "veiculos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      viagens: {
        Row: {
          adiantamento_acertado: boolean
          adiantamento_acertado_em: string | null
          adiantamento_gasto: number
          adiantamento_saldo: number | null
          atualizado_em: string
          carga: string | null
          cliente: string | null
          cliente_id: string | null
          combustivel_status: string | null
          combustivel_valor: number | null
          comissao_percentual: number
          comissao_valor: number
          criado_em: string
          criado_por: string | null
          data_hora_chegada: string | null
          data_prevista: string
          data_prevista_chegada: string | null
          destino: string
          endereco_entrega: string | null
          exige_canhoto: boolean
          forma_pagamento_frete: string | null
          forma_recebimento_id: string | null
          gasto_proprio_bolso: number
          id: string
          iniciada_em: string | null
          km_final: number | null
          km_inicial: number | null
          local_chegada: string | null
          motorista_id: string
          observacoes: string | null
          observacoes_finais: string | null
          origem: string
          resultado_operacional: number | null
          status: string
          tenant_id: string
          total_despesas: number
          valor_adiantamento: number
          valor_frete: number
          valor_frete_total: number
          veiculo_id: string
        }
        ComputedFields: never
        Insert: {
          adiantamento_acertado?: boolean
          adiantamento_acertado_em?: string | null
          adiantamento_gasto?: number
          adiantamento_saldo?: never
          atualizado_em?: string
          carga?: string | null
          cliente?: string | null
          cliente_id?: string | null
          combustivel_status?: string | null
          combustivel_valor?: number | null
          comissao_percentual?: number
          comissao_valor?: number
          criado_em?: string
          criado_por?: string | null
          data_hora_chegada?: string | null
          data_prevista?: string
          data_prevista_chegada?: string | null
          destino: string
          endereco_entrega?: string | null
          exige_canhoto: boolean
          forma_pagamento_frete?: string | null
          forma_recebimento_id?: string | null
          gasto_proprio_bolso?: number
          id?: string
          iniciada_em?: string | null
          km_final?: number | null
          km_inicial?: number | null
          local_chegada?: string | null
          motorista_id: string
          observacoes?: string | null
          observacoes_finais?: string | null
          origem: string
          resultado_operacional?: never
          status?: string
          tenant_id?: string
          total_despesas?: number
          valor_adiantamento?: number
          valor_frete?: number
          valor_frete_total?: number
          veiculo_id: string
        }
        Update: {
          adiantamento_acertado?: boolean
          adiantamento_acertado_em?: string | null
          adiantamento_gasto?: number
          adiantamento_saldo?: never
          atualizado_em?: string
          carga?: string | null
          cliente?: string | null
          cliente_id?: string | null
          combustivel_status?: string | null
          combustivel_valor?: number | null
          comissao_percentual?: number
          comissao_valor?: number
          criado_em?: string
          criado_por?: string | null
          data_hora_chegada?: string | null
          data_prevista?: string
          data_prevista_chegada?: string | null
          destino?: string
          endereco_entrega?: string | null
          exige_canhoto?: boolean
          forma_pagamento_frete?: string | null
          forma_recebimento_id?: string | null
          gasto_proprio_bolso?: number
          id?: string
          iniciada_em?: string | null
          km_final?: number | null
          km_inicial?: number | null
          local_chegada?: string | null
          motorista_id?: string
          observacoes?: string | null
          observacoes_finais?: string | null
          origem?: string
          resultado_operacional?: never
          status?: string
          tenant_id?: string
          total_despesas?: number
          valor_adiantamento?: number
          valor_frete?: number
          valor_frete_total?: number
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "viagens_cliente_fk"
            columns: ["tenant_id", "cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "viagens_forma_recebimento_fk"
            columns: ["tenant_id", "forma_recebimento_id"]
            isOneToOne: false
            referencedRelation: "formas_recebimento"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "viagens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viagens_tenant_id_motorista_id_fkey"
            columns: ["tenant_id", "motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "viagens_tenant_id_veiculo_id_fkey"
            columns: ["tenant_id", "veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      alertas_gestor: {
        Args: Record<PropertyKey, never>
        Returns: {
          destino: string
          gravidade: string
          mensagem: string
          referencia_id: string
        }[]
      }
      ativar_aparelho: {
        Args: { p_codigo: string; p_cpf: string }
        Returns: boolean
      }
      concluir_primeiro_acesso: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      criar_tenant: {
        Args: { p_nome: string; p_nome_usuario?: string }
        Returns: string
      }
      criar_viagem_motorista: {
        Args: {
          p_carga?: string
          p_cliente?: string
          p_data_prevista?: string
          p_destino: string
          p_id: string
          p_observacoes?: string
          p_origem: string
          p_valor_frete: number
          p_veiculo_id: string
        }
        Returns: undefined
      }
      definir_acesso_usuario: {
        Args: { p_ativo: boolean; p_usuario_id: string }
        Returns: undefined
      }
      desempenho_por_veiculo: {
        Args: { p_fim: string; p_inicio: string }
        Returns: {
          combustivel: number
          comissoes: number
          custo_fixo_por_km: number
          custos_fixos: number
          custos_fixos_proprios: number
          custos_fixos_rateados: number
          despesas: number
          faturamento: number
          km_rodado: number
          manutencoes: number
          margem_percentual: number
          modelo: string
          placa: string
          resultado: number
          resultado_operacional: number
          veiculo_id: string
          viagens: number
          viagens_combustivel_estimado: number
        }[]
      }
      editar_viagem_motorista: {
        Args: {
          p_carga?: string
          p_cliente?: string
          p_data_prevista?: string
          p_destino: string
          p_id: string
          p_observacoes?: string
          p_origem: string
          p_valor_frete: number
          p_veiculo_id: string
        }
        Returns: undefined
      }
      excluir_viagem: { Args: { p_viagem_id: string }; Returns: string[] }
      finalizar_viagem: {
        Args: {
          p_data_hora_chegada?: string
          p_km_final: number
          p_local_chegada?: string
          p_observacoes_finais?: string
          p_viagem_id: string
        }
        Returns: undefined
      }
      gerar_codigo_ativacao: {
        Args: { p_motorista_id: string }
        Returns: string
      }
      gerar_recebimentos: { Args: { p_viagem_id: string }; Returns: undefined }
      iniciar_viagem: {
        Args: {
          p_iniciada_em?: string
          p_km_inicial: number
          p_viagem_id: string
        }
        Returns: undefined
      }
      meu_acesso: {
        Args: Record<PropertyKey, never>
        Returns: {
          assinatura_dias_carencia: number
          assinatura_dias_restantes: number
          assinatura_em_carencia: boolean
          assinatura_liberada: boolean
          assinatura_status: string
          motorista_id: string
          nome: string
          papel: string
          primeiro_acesso: boolean
          tenant_id: string
          tenant_nome: string
        }[]
      }
      minha_plataforma: {
        Args: Record<PropertyKey, never>
        Returns: {
          primeiro_acesso: boolean
        }[]
      }
      minhas_configuracoes: {
        Args: Record<PropertyKey, never>
        Returns: {
          exige_canhoto: boolean
        }[]
      }
      parada_sugerida: {
        Args: { p_viagem_id: string }
        Returns: {
          local_nome: string
          media_estrelas: number
          vezes: number
        }[]
      }
      plataforma_assinatura: {
        Args: { p_acao: string; p_dias?: number; p_tenant_id: string }
        Returns: undefined
      }
      plataforma_empresas: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_email: string
          admin_id: string
          admin_nome: string
          admin_ultimo_login: string
          assinatura_dias_restantes: number
          assinatura_liberada: boolean
          assinatura_status: string
          criado_em: string
          nome: string
          pago_ate: string
          qtd_motoristas: number
          qtd_usuarios: number
          qtd_veiculos: number
          tenant_id: string
          trial_expira_em: string
        }[]
      }
      plataforma_usuarios: {
        Args: { p_tenant_id: string }
        Returns: {
          ativo: boolean
          id: string
          login: string
          nome: string
          papel: string
          primeiro_acesso: boolean
          ultimo_login: string
        }[]
      }
      resumo_financeiro: {
        Args: { p_fim: string; p_inicio: string }
        Returns: {
          adiantamento_a_devolver: number
          adiantamento_a_reembolsar: number
          adiantamentos_abertos: number
          combustivel: number
          comissoes: number
          custos_fixos: number
          custos_operacionais: number
          despesas: number
          faturamento: number
          km_rodado: number
          manutencoes: number
          resultado: number
          viagens: number
          viagens_combustivel_estimado: number
        }[]
      }
      resumo_motorista: {
        Args: { p_fim: string; p_inicio: string }
        Returns: {
          comissao: number
          km_rodado: number
          viagens: number
        }[]
      }
      revogar_aparelho: { Args: { p_motorista_id: string }; Returns: undefined }
      salvar_configuracoes: {
        Args: { p_exige_canhoto: boolean }
        Returns: undefined
      }
      sou_superadmin: { Args: Record<PropertyKey, never>; Returns: boolean }
      sugerir_adiantamento: {
        Args: { p_destino: string; p_origem: string }
        Returns: {
          quantidade: number
          valor: number
        }[]
      }
      tirar_do_custo_geral: {
        Args: { p_custo_fixo_id: string; p_veiculo_id: string }
        Returns: undefined
      }
      usuarios_da_empresa: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          id: string
          login: string
          motorista_id: string
          nome: string
          papel: string
          primeiro_acesso: boolean
          ultimo_login: string
        }[]
      }
      viagens_do_motorista: {
        Args: Record<PropertyKey, never>
        Returns: {
          adiantamento_acertado: boolean
          adiantamento_gasto: number
          adiantamento_saldo: number
          atualizado_em: string
          carga: string
          cliente: string
          comissao_percentual: number
          comissao_valor: number
          data_hora_chegada: string
          data_prevista: string
          data_prevista_chegada: string
          destino: string
          editavel: boolean
          endereco_entrega: string
          exige_canhoto: boolean
          forma_pagamento_frete: string
          gasto_proprio_bolso: number
          id: string
          iniciada_em: string
          km_final: number
          km_inicial: number
          local_chegada: string
          observacoes: string
          observacoes_finais: string
          origem: string
          status: string
          valor_adiantamento: number
          valor_frete: number
          valor_frete_total: number
          veiculo_id: string
        }[]
      }
      voltar_ao_custo_geral: {
        Args: { p_custo_fixo_id: string; p_veiculo_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
