import { formatarKm } from '@/utils/formato';

// Regras da viagem usadas no app do motorista e no painel do gestor.

/** Acima disso, o km final provavelmente foi digitado errado (um dígito a mais, número repetido). */
export const KM_MAXIMO_POR_VIAGEM = 5000;

/**
 * Aviso quando o km rodado passa do limite. Não bloqueia: quem digitou confere e confirma
 * tocando em Finalizar de novo com o mesmo número.
 */
export function avisoKmRodado(kmInicial: number | null, kmFinal: number): string | null {
  if (kmInicial === null) return null;
  const rodado = kmFinal - kmInicial;
  if (rodado <= KM_MAXIMO_POR_VIAGEM) return null;
  return (
    `Pelo km final, esta viagem rodou ${formatarKm(rodado)}. Confira o número do odômetro. ` +
    'Se estiver certo, toque em finalizar de novo.'
  );
}

/**
 * Km de um abastecimento conferido com a viagem.
 * `erro` bloqueia (antes da saída ou depois da chegada); `aviso` pede para conferir e salvar de novo
 * (rodou mais que o normal para uma viagem desde o km inicial).
 */
export function conferirKmAbastecimento(
  viagem: { km_inicial: number | null; km_final: number | null },
  km: number,
): { erro: string } | { aviso: string } | null {
  if (viagem.km_inicial !== null && km < viagem.km_inicial) {
    return { erro: `O km não pode ser menor que o km inicial da viagem (${formatarKm(viagem.km_inicial)}).` };
  }
  if (viagem.km_final !== null && km > viagem.km_final) {
    return { erro: `O km não pode ser maior que o km final da viagem (${formatarKm(viagem.km_final)}).` };
  }
  if (viagem.km_inicial !== null && km - viagem.km_inicial > KM_MAXIMO_POR_VIAGEM) {
    return {
      aviso:
        `Por este km, o caminhão já teria rodado ${formatarKm(km - viagem.km_inicial)} desde a saída ` +
        `(km inicial ${formatarKm(viagem.km_inicial)}). Confira o número do odômetro. Se estiver certo, salve de novo.`,
    };
  }
  return null;
}
