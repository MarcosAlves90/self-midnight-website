# Teste de perícia executável — Design

## Objetivo

Expor uma operação de domínio para testes de perícia que preserve a identidade da perícia e reutilize o resolvedor determinístico de testes já adotado pelo motor.

## Escopo

- adicionar request e resultado próprios para perícia;
- validar `skillId`, modificadores, alvo e roller antes da rolagem;
- delegar o cálculo de d20, margem, grau e explicação a `check-resolution`;
- manter a operação pura, sem depender de personagem, sessão, persistência ou UI.

## Fora de escopo

- derivar automaticamente o bônus a partir de `CharacterDocument`;
- impor treinamento, atributo ou circunstância sem dados explícitos do chamador;
- resolver testes opostos, ações estendidas ou mudanças de estado;
- alterar a regra genérica de graus do resolvedor.

## Contrato

```ts
interface SkillCheckRequest {
  skillId: string;
  modifiers: readonly CheckModifier[];
  target: CheckTarget;
}

interface SkillCheckResolution {
  request: SkillCheckRequest;
  check: ResolutionResult;
}

function resolveSkillCheck(
  request: SkillCheckRequest,
  rollD20?: D20Roller,
): SkillCheckResolution;
```

## Invariantes

- uma chamada produz uma única rolagem;
- `check.request.kind` é sempre `pericia`;
- `skillId` é preservado para auditoria e integração futura;
- uma request inválida não chama o roller;
- nenhum objeto de entrada é mutado.
