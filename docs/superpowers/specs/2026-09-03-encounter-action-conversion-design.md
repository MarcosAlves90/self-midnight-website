# Conversão de ação no encontro — Design

## Objetivo

Permitir que o participante troque sua ação padrão por uma ação de movimento adicional no turno atual, sem alterar o orçamento permanente nem duplicar a regra nos executores de ataque/salvamento.

## Regra e evidência

- `LIVRO — Cap. 8, p. 178:` o turno oferece uma ação padrão e uma ação de movimento; a ação padrão pode ser convertida em uma segunda ação de movimento.
- `EncounterState` já controla o orçamento transitório por participante e restringe alterações ao participante ativo; a conversão deve ser uma transição desse mesmo estado.

## Escopo

- adicionar um evento explícito `convert-action` para converter `standard` em `move`;
- validar encontro iniciado, participante ativo, origem e destino permitidos;
- decrementar exatamente uma ação padrão e incrementar exatamente uma ação de movimento;
- expor um helper público para criar o evento sem duplicar a validação;
- manter consumo direto de `standard`, `move` e `free` inalterado.

## Fora de escopo

- ação extra por esforço extra;
- ações livres ilimitadas e reações;
- conversão inversa de movimento em padrão;
- integração com UI, persistência remota, log ou autorização de campanha.

## Invariantes

- somente `standard → move` é aceito nesta fatia;
- a conversão exige saldo de ação padrão e respeita o turno ativo;
- o resultado é imutável e preserva participantes, ordem, rodada e ações dos demais;
- falhas não expõem decremento/incremento parcial;
- o helper retorna um evento serializável e não altera o estado.
