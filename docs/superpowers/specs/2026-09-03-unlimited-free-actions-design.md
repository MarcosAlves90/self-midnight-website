# Ações livres ilimitadas — Design

## Objetivo

Corrigir o orçamento de ações do encontro para que uma ação livre não seja tratada como um slot consumível, mantendo a representação existente compatível com estados persistidos.

## Regra e evidência

- `LIVRO — Cap. 8, p. 178:` ações livres ocupam tempo desprezível e o personagem pode realizar quantas quiser no próprio turno.
- O orçamento atual contém `free: 1` como limite técnico histórico; nenhum componente do domínio deve usar esse campo para bloquear a segunda ação livre.

## Escopo

- manter `ActionBudget.free` na forma serializável atual para compatibilidade;
- validar o evento `spend-action` livre normalmente quanto a encontro, participante e turno;
- não decrementar `free` ao registrar uma ação livre;
- retornar `changed: false` quando a ação não altera o estado material;
- permitir várias ações livres no mesmo turno e reiniciar o marcador compatível ao avançar o turno.

## Fora de escopo

- converter ações, ação extra por esforço extra ou reações;
- criar log append-only, contador de uso livre ou UI;
- migrar dados remotos fora do estado de encontro.

## Invariantes

- cada ação livre válida continua exigindo participante ativo e encontro iniciado;
- ações `standard` e `move` continuam consumindo seus saldos;
- o marcador `free` não é decrementado nem usado como bloqueio;
- chamadas repetidas são idempotentes sobre o estado, sem aliasing ou mutação;
- falhas de validação permanecem determinísticas.
