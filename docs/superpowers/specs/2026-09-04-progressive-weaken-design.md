# Design Spec — Progressive Weaken

## Contexto

O executor de `Weaken` já registra a perda e o estado recupera um ponto no
fim do turno do alvo. Faltava suportar o extra `Progressive`, que exige nova
resistência enquanto o alvo não resiste.

## Fonte normativa

O PDF primário em inglês, *Mutants & Masterminds Deluxe Hero's Handbook*,
Capítulo 6, p. 186, define que Progressive Weaken faz nova resistência no fim
de cada turno: falha reduz novamente o traço, sucesso encerra o efeito, e os
pontos já perdidos continuam recuperando à razão de 1 por turno.

## Decisão

Adicionar uma marca opcional `progressive` ao `WeakenedTrait`. A aplicação
inicial de um Weaken com `progressiva` marca o ledger como ativo. Uma nova
operação explícita `executeProgressivePowerWeaken` faz somente a resistência:
falha atualiza os pontos e mantém a marca; sucesso remove a marca sem restaurar
pontos. Enquanto a marca existe, a recuperação normal de fim de turno fica
suspensa; após resistir, a recuperação volta no próximo turno.

`advanceEncounterTurn` recebe uma agenda explícita keyed pelo participante que
encerra o turno, seguindo a janela normativa sem relógio global nem execução
automática escondida.

## Fora de escopo

- múltiplos traços por manutenção, `Simultaneous`, `Broad` e `Precise`;
- inventário de traços de objetos, dano/Toughness automático, geometria, UI,
  histórico, persistência ou replay;
- escolher automaticamente qual manutenção o mestre deve agendar.

## Critérios de aceite

- aplicação inicial marca Progressive sem alterar o comportamento legado;
- falha de manutenção aumenta a perda até o rank máximo;
- sucesso encerra Progressive e preserva os pontos perdidos;
- recuperação normal não ocorre enquanto o efeito está ativo e volta depois;
- agenda executa no fim do turno do alvo sem consumir ação.

## Evidência TDD

- RED reproduziu 6 falhas em duas rodadas: 4 para o ledger/executor e 2 para
  a agenda de fim de turno.
- GREEN passou 95 testes focados de sessão, Weaken e avanço de turno.
- Os gates completos serão registrados após a publicação.
