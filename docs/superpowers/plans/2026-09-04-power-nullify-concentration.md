# Power Nullify Concentration Implementation Plan

> **Para agentes:** executar em ciclo TDD, observando RED antes de alterar
> produção e mantendo `origin/main` intacta.

## Objetivo

Implementar o extra `Concentration` de Nulificar com ledger serializável,
manutenção explícita por ação padrão e tentativa de reativação por Esforço
Extra.

## Escopo técnico

- `concentracao-nulificar` no catálogo de extras específicos.
- Tipos e validação de `PowerNullifyConcentration`.
- Ledger no resultado singular e em cada alvo Simultaneous.
- Executors públicos de manutenção e reativação.
- Benefício de sessão `nullify-reactivation`.
- Testes de regras, imutabilidade e API pública.

## Fora de escopo

- Scheduler ou expiração automática da concentração.
- Interrupção por dano, atordoamento ou condições não modeladas.
- Persistência de efeitos ativos fora do resultado serializável.
- UI, derivação automática de dados da ficha, Área e combinações com
  Progressive.

## Tarefas

### 1. Especificação e RED

- [x] Registrar regra primária, evidências, invariantes e limites no SDD.
- [x] Adicionar testes para catálogo, criação do ledger, manutenção e
      reativação.
- [x] Executar a suíte focada e confirmar falhas por ausência do contrato.

### 2. Catálogo e tipos de sessão

- [x] Adicionar `concentracao-nulificar` ao catálogo sem reutilizar a falha
      genérica `concentracao`.
- [x] Adicionar `nullify-reactivation` a `ExtraEffortBenefit` e à validação do
      reducer de sessão.

### 3. Executor de Nulificar

- [x] Adicionar `effectUserId` opcional ao alvo e validar sua coerência.
- [x] Criar o token de concentração somente em vitória de Nulificar.
- [x] Propagar tokens por uso singular e por alvo Simultaneous.

### 4. Manutenção e reativação

- [x] Implementar manutenção com uma ação padrão, chave do próximo turno e
      rejeição de tokens vencidos.
- [x] Implementar nova oposição de reativação, consumindo apenas Esforço
      Extra e retornando estado de sessão.
- [x] Exportar funções e tipos pelo barrel de `power-uses`.

### 5. Verificação e publicação

- [x] Rodar testes focados, regressão completa, typecheck, lint, build,
      Prettier e diff check.
- [x] Atualizar o vault Obsidian com evidência, implementação, limites e
      publicação.
- [x] Commitar com Conventional Commit e publicar somente em
      `origin/release/general`.
