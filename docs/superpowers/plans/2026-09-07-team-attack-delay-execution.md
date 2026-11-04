# Plano: Delay e execução de Team Attack

## Fatia

Integrar Team Attack ao estado de encontro com Delay explícito e consumo
multiator atômico, mantendo a resolução coletiva e as consequências dos efeitos
em módulos separados.

## Tarefas

- [x] 1. Escrever RED para Delay sem custo, bloqueio após ação, avanço de
     iniciativa, expiração de marcador e pré-condições de coordenação.
- [x] 2. Implementar estado/eventos `delay-turn` e `spend-team-attack`, com
     consumo atômico e integração ao avanço de rodada.
- [x] 3. Implementar `executeTeamAttack`, exportar o caller e cobrir roller,
     ação padrão, Teamwork e imutabilidade.
- [x] 4. Rodar gates completos, atualizar Obsidian, criar commit local e
     apresentar a fatia antes de publicar.

## Critérios de aceite

- Dois atacantes podem atrasar e executar Team Attack quando o mais lento está
  ativo.
- Delay não reduz standard/move e não pode ocorrer após qualquer ação relevante.
- A execução reduz exatamente uma standard de cada membro.
- Um atacante fora da ordem, sem Delay ou sem standard bloqueia antes do d20.
- Ao atravessar a rodada sem Team Attack, o Delay pendente é descartado e a
  nova rodada recebe orçamento normal.
- Falha de validação deixa encontro e budgets intactos.
- Typecheck, lint, testes, Prettier, build e diff check permanecem verdes.
