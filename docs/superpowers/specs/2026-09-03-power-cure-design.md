# Especificação — Uso do Poder Cura

## Contexto

O catálogo já possui o efeito `cura`, mas um poder desse tipo ainda não altera uma sessão. O motor precisa representar o uso jogável do efeito: ação declarada, teste de Cura contra CD 10 e recuperação das condições de Dano sem confundir o poder com a perícia Tratamento.

## Regra de referência

- `LIVRO — Cap. 5, seção Cura, p. 103:` Cura é um efeito geral de ação padrão, alcance perto e duração instantânea.
- O usuário toca o alvo e faz um teste de Cura contra CD 10; cada grau de sucesso remove uma condição de Dano, começando pela pior.
- Se o alvo estiver Moribundo, o primeiro grau de sucesso o estabiliza, removendo Moribundo. Cura pode ser usada no próprio usuário se ele puder realizar a ação.
- Se o teste falhar, uma nova tentativa exige esperar um minuto ou usar esforço extra; essa repetição fica fora desta fatia.

## Contrato

Criar `executePowerCure(encounter, session, request, rollD20?)` em `power-uses`:

```ts
interface PowerCureRule {
  effectId: string;
  actionType: EncounterActionType;
}

interface PowerCureUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerCureRule;
  modifiers: readonly CheckModifier[];
}
```

- O executor exige que `rule.effectId` aponte para o efeito `cura` e deriva o bônus de teste da graduação efetiva do perfil do poder.
- O teste usa `kind: "pericia"`, alvo `CD de Cura = 10` e modificadores `[Cura rank, ...request.modifiers]`.
- O `actionType` continua explícito para respeitar o orçamento do encontro e futuras reduções de ação por extra.
- O retorno expõe resolução, efeito, ação consumida, encontro derivado, sessão derivada, eventos e unidades recuperadas.

## Política de recuperação

- Em falha, o encontro ainda consome a ação declarada, mas a sessão não muda e nenhum evento é emitido.
- Em sucesso, recupera no máximo `resolution.degree` unidades, na ordem `moribundo`, `incapacitado`, `abatido`, `tonto`; `morto` não é removido sem o extra Ressurreição.
- Depois das condições, cada grau restante remove uma penalidade temporária de Resistência originada por `damage-resistance`.
- O primeiro grau que remove Moribundo estabiliza o alvo; não são feitas rolagens adicionais e nenhum dano/fadiga é apagado implicitamente.

## Invariantes

- A ação e o estado de sessão são derivados sem mutar as entradas.
- A validação do poder/efeito ocorre antes da rolagem; o alvo morto sem Ressurreição não é tratado como recuperável nesta fatia.
- Apenas condições de Dano e penalidades identificadas pela origem `damage-resistance` podem ser removidas.
- O extra Energizante, Ressurreição, Área, À Distância, Empático e Persistente não é inferido pela descrição ou pelo nome do modificador; cada um exige uma fatia própria.

## Fora de escopo

- Extras de Cura, Cura em Área, teste de ataque para À Distância, doenças/venenos, fadiga, Ressurreição e novas tentativas após falha.
- Tratamento, recuperação por descanso/regeneração, histórico persistido, autorização, sincronização e UI.

## Critérios de aceite

1. Um poder `cura` bem-sucedido usa sua graduação como bônus, consome a ação e remove condições na ordem correta.
2. Moribundo é removido no primeiro grau de sucesso; Cura pode ter ator e alvo iguais quando o alvo estiver apto.
3. Falha consome a ação, mas preserva a sessão e seus eventos.
4. Efeito incorreto, poder sem `cura`, alvo sem condição recuperável e estado inválido falham antes da rolagem.
5. Barrel público, testes focados, suíte completa, typecheck, lint, build e `git diff --check` passam.

## Relações

- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
- [[2026-09-03-moribund-treatment-design]]
