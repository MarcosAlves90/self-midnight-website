# Ficha Legalizável — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (\`- [ ]\`) syntax for tracking.

**Goal:** Integrar vantagens tipadas, economia centralizada de pontos de poder e validação agregada de fichas sem perder fichas antigas, com feedback claro na tela de status e no intercâmbio estruturado.

**Architecture:** Manter regras puras em módulos de domínio (advantages e character-build), deixar o contexto da ficha como dono da persistência/dirty state, e fazer UI, mapper e intercâmbio consumirem o mesmo relatório de economia. O catálogo inicial cobre as vantagens oficiais identificáveis no livro em forma de dados curtos; mecânicas especiais continuam explicitamente sinalizadas como não automatizadas até haver suporte próprio.

**Tech Stack:** TypeScript, React 19, Next.js 16, Vitest, React server-render markup tests, Radix UI existente e tipos CharacterDocument/Power atuais.

**Spec:** docs/superpowers/specs/2026-09-02-character-economy-design.md

## Global Constraints

- Preservar a semântica atual de extraPoints como ajuste de orçamento da ficha; não misturar isso com Pontos Heroicos.
- Não criar dependência nova de Firebase nem impedir execução local sem Firebase.
- Não transformar texto do livro em cópia extensa: usar nomes necessários, resumos curtos e referências internas já documentadas.
- Regras de custo e limite devem existir em funções puras testáveis; componentes não podem duplicar fórmulas.
- Uma ficha legada sem advantages deve hidratar como []; ser editável e continuar exportável.
- Campos desconhecidos e extensões devem ser preservados no intercâmbio; versões futuras devem ser rejeitadas com erro explícito.
- Vantagem desconhecida no banco não pode ser descartada silenciosamente: permanece na ficha e aparece como aviso/não avaliável.
- Fazer um commit pequeno e verificável ao final de cada tarefa funcional, usando Conventional Commits.

---

## Task 1: Criar o catálogo tipado de vantagens

**Files:**
- Create: src/modules/advantages/domain/types.ts
- Create: src/modules/advantages/catalog.ts
- Create: src/modules/advantages/index.ts
- Test: src/modules/advantages/catalog.test.ts

- [ ] RED: Escrever testes que exijam as quatro categorias (combate, pericia, sorte, geral), custo fixo de 1 PP por grau, distinção entre vantagens ranqueadas e não ranqueadas, limite de graus quando aplicável e presença dos nomes-base do catálogo de combate/perícia/sorte/geral do livro.
- [ ] GREEN: Implementar AdvantageCategory, AdvantageDefinition e AdvantageInstance exatamente com os contratos da especificação. Exportar um catálogo indexado por id, com IDs estáveis, name, category, ranked, maxRanks?, costPerRank: 1 e summary curto em português. Incluir apenas dados necessários para seleção e custo; não adicionar execução automática de cada regra especial.
- [ ] REFACTOR: Centralizar lookup por ID e validação básica de definição para que UI, economia e intercâmbio não mantenham listas paralelas. Manter resumos descritivos sem reproduzir parágrafos do livro.
- [ ] Executar npm test -- --run src/modules/advantages/catalog.test.ts e npm run type.
- [ ] Commit: feat(advantages): add typed advantage catalog.

## Task 2: Tornar vantagens parte do modelo persistido e da hidratação legada

**Files:**
- Modify: src/lib/types/character.ts
- Modify: src/lib/mappers/character-mapper.ts
- Modify: src/contexts/CharacterSheetContext.tsx
- Test: src/lib/mappers/character-mapper.test.ts
- Test: src/contexts/character-sheet-advantages.test.tsx

- [ ] RED: Adicionar teste de mapper para um documento v1 sem advantages, esperando []; teste para documento com instâncias preservando id, advantageId, ranks e notes; teste de fingerprint/dirty state que diferencie uma alteração somente em vantagens. Usar renderToStaticMarkup/providers e mocks mínimos no padrão dos testes de contexto existentes, sem adicionar uma biblioteca de DOM.
- [ ] GREEN: Adicionar advantages: AdvantageInstance[] a CharacterDocument, CharacterSheetState e CharacterSheetContextType; hidratar com data.advantages ?? []; criar updateAdvantages seguindo applyListSectionUpdate; incluir vantagens no fingerprint, no merge de sincronização e no objeto de ações memoizado. Ajustar fixtures, construtores e formulários que criam CharacterDocument até o typecheck voltar a passar.
- [ ] REFACTOR: Garantir que a atualização use cópias imutáveis, não gere dirty state quando o conteúdo não mudou e não resete vantagens durante troca de personagem/refresh. Manter o contexto desacoplado do catálogo para permitir extensões desconhecidas.
- [ ] Executar npm test -- --run src/lib/mappers/character-mapper.test.ts src/contexts/character-sheet-advantages.test.tsx e npm run type.
- [ ] Commit: feat(character): persist advantages in sheet state.

## Task 3: Implementar a economia pura de pontos de poder

**Files:**
- Create: src/modules/character-build/domain/types.ts
- Create: src/modules/character-build/domain/economy.ts
- Create: src/modules/character-build/index.ts
- Test: src/modules/character-build/domain/economy.test.ts

- [ ] RED: Criar fixtures mínimas e testes para: orçamento inicial powerLevel * 15 + extraPoints; PL10 gerando 150 PP; atributos a 2 PP/grau; defesas a 1 PP/ponto; perícias em ceil(sum(value)/2) ignorando others; vantagens a 1 PP/grau; poderes usando calculatePowerTotalCost; total por categoria; saldo positivo, zero e negativo.
- [ ] GREEN: Implementar CharacterBudgetInput, PowerPointBreakdown e calculatePowerPointBreakdown(input) como função pura. Representar initial, totalSpent e remaining, com categorias attributes, defenses, skills, advantages e powers. Usar os IDs dos atributos recebidos para manter a função independente do contexto React e reutilizar o custo de poderes existente.
- [ ] REFACTOR: Normalizar entradas ausentes apenas onde o contrato já permite (value?, others?); não alterar o cálculo existente de poderes nem incorporar regras especulativas de equipamento, combate ou Pontos Heroicos.
- [ ] Executar npm test -- --run src/modules/character-build/domain/economy.test.ts e npm run type.
- [ ] Commit: feat(character-build): centralize power point accounting.

## Task 4: Agregar validação de legalidade e corrigir o limite efetivo de poderes

**Files:**
- Modify: src/modules/powers/domain/power-validation.ts
- Create: src/modules/powers/domain/power-validation.test.ts
- Create: src/modules/character-build/domain/validation.ts
- Create: src/modules/character-build/domain/validation.test.ts
- Modify: src/modules/character-build/index.ts

- [ ] RED: Testar que effectOptions[effect.id].range sobrescreve o alcance estático ao decidir o limite de attack + effect; cobrir poder acima do limite, dentro do limite e checkPowerLimitDomain booleano compatível. Adicionar testes agregados para saldo negativo, vantagem desconhecida, vantagem não ranqueada com graus indevidos, grau acima de maxRanks, duplicidade de vantagem não ranqueada, perícia acima do teto e os três pares de defesa.
- [ ] RED: Adicionar caso em que não existe perfil de ataque suficiente para verificar attack + effect, esperando severity: "not-evaluable" em vez de erro falso; adicionar caso para item desconhecido e caso de entrada incompleta.
- [ ] GREEN: Implementar RuleViolation e CharacterBuildReport, validateCharacterBuild(input) e helpers de violações. Validar na ordem orçamento → instâncias/definições de vantagem → teto de perícia → pares de defesa → limites efetivos dos poderes → itens não avaliáveis. Usar effectOptions?.[effect.id]?.range ?? effect.range e manter checkPowerLimitDomain como wrapper booleano para consumidores existentes.
- [ ] REFACTOR: Evitar dependência circular entre poderes e character-build; se power-validation precisar do tipo de violação, importar somente tipo ou manter o tipo em um módulo de tipos neutro. Cada violação deve conter code, path, severity, message, actual? e limit?, com paths estáveis para UI e importação.
- [ ] Executar npm test -- --run src/modules/powers/domain/power-validation.test.ts src/modules/character-build/domain/validation.test.ts e npm run type.
- [ ] Commit: fix(character-build): validate aggregate sheet limits.

## Task 5: Integrar relatório e edição de vantagens ao contexto de status

**Files:**
- Modify: src/contexts/CharacterSheetContext.tsx
- Modify: src/components/pages/status/advanced-status/advanced-status.tsx
- Modify: src/components/pages/status/status-page-content.tsx
- Create: src/components/pages/status/advantages/index.tsx
- Create: src/components/pages/status/advantages/advantage-list.tsx
- Create: src/components/pages/status/advantages/advantage-card.tsx
- Test: src/components/pages/status/advantages/advantages.test.tsx

- [ ] RED: Testar por markup acessível que a seção exibe vantagens, categoria, graus, custo e resumo; permite selecionar uma vantagem do catálogo, alterar graus/notas, remover uma instância e mostrar custo total; exibe aviso preservando uma vantagem desconhecida. Testar que o status mostra saldo e violações derivadas do mesmo relatório, sem uma segunda fórmula local.
- [ ] GREEN: Criar seção de vantagens focada em composição: busca/filtro por categoria, seletor de definição, controle de graus limitado por ranked/maxRanks, notas opcionais, remoção e resumo de PP. Criar instâncias com IDs estáveis no cliente e chamar updateAdvantages. Calcular o relatório com os dados atuais de atributos, defesas, perícias, vantagens e poderes, exibindo estados error, warning e not-evaluable de forma legível.
- [ ] GREEN: Inserir a seção na página de status em local consistente com características/perícias/poderes. Substituir o cálculo duplicado de orçamento/categorias em advanced-status.tsx pelo calculatePowerPointBreakdown/validateCharacterBuild; preservar os roll buttons e a apresentação existente de defesas.
- [ ] REFACTOR: Manter componentes pequenos e sem regra de custo própria; usar labels, foco por teclado, estados vazios e layout responsivo para desktop/mobile. Não criar rota nova nem acoplar a seção à galeria.
- [ ] Executar npm test -- --run src/components/pages/status/advantages/advantages.test.tsx e npm run lint.
- [ ] Commit: feat(status): add advantage editor and legality feedback.

## Task 6: Evoluir o intercâmbio para v2 com migração reversível e extensível

**Files:**
- Modify: src/lib/character-exchange/constants.ts
- Modify: src/lib/character-exchange/types.ts
- Modify: src/lib/character-exchange/migrations.ts
- Modify: src/lib/character-exchange/validate.ts
- Modify: src/lib/character-exchange/export.ts
- Modify: src/lib/character-exchange/import.ts
- Modify: src/lib/character-exchange/template.ts
- Modify: src/lib/character-exchange/*.test.ts (testes existentes relevantes)
- Create: src/lib/character-exchange/advantages.test.ts

- [ ] RED: Atualizar testes para o contrato v2: exportação usa version: 2; um pack v1 é migrado adicionando advantages: []; migração é idempotente; versão futura é rejeitada; campos desconhecidos no pack/personagem continuam presentes; vantagem conhecida faz round-trip com ranks/notes; extensão nomeada desconhecida é preservada; instância oficial desconhecida produz erro de validação quando não marcada como extensão.
- [ ] GREEN: Definir CURRENT_CHARACTER_PACK_VERSION = 2; adicionar vantagens aos tipos PortableCharacter/planos de importação; fazer migrateCharacterPack converter v1→v2 sem remover campos; tornar validação compatível somente com a versão canônica após migração; exportar vantagens com IDs estáveis; importar sem reescrever IDs de definições e rekeying apenas das instâncias quando necessário. Manter extensions como ponto de extensão versionado.
- [ ] GREEN: Atualizar minimal example, example completo e CHARACTER_PACK_AI_GUIDE para explicar formato v2, workflow de preenchimento sem acesso ao site, campos obrigatórios/opcionais, IDs, categorias, graus, limites, poderes, extensões, erros e exemplos de personagem com vantagens. Usar exemplos completos e válidos, mas resumos próprios e curtos.
- [ ] REFACTOR: Centralizar mensagem de versão/validação, evitar condicionais v1 espalhadas e preservar o comportamento atual de imagens, pastas e poderes. Verificar que exportar → parsear → importar não cria duplicatas nem perde extensões.
- [ ] Executar npm test -- --run src/lib/character-exchange e npm run type.
- [ ] Commit: feat(exchange): migrate character packs to v2.

## Task 7: Atualizar fixtures, formulários e superfícies consumidoras

**Files:**
- Modify: src/components/pages/gallery/new-character-form.tsx
- Modify: src/app/dashboard/page.tsx
- Modify: src/components/pages/dashboard/use-dashboard-recent-characters.ts
- Modify: src/components/pages/gallery/character-card.tsx
- Modify: src/components/pages/gallery/character-gallery.tsx
- Modify: src/components/pages/gallery/gallery-grid.tsx
- Modify: src/components/pages/gallery/use-gallery.ts
- Modify: src/components/ui/custom/sidebar/character-switcher.tsx
- Modify: src/contexts/CharacterContext.tsx
- Modify: src/hooks/use-character-persistence.ts
- Modify: src/services/character-resolver.ts
- Modify: src/services/character-storage.ts
- Modify: src/services/persistence-manager.ts
- Modify: src/services/repository/character-repo.ts
- Modify: src/services/repository/lazy-character-repo.ts
- Test: src/components/pages/gallery/character-gallery-export.test.ts
- Test: src/components/pages/gallery/character-card.test.tsx
- Test: src/services/repository/character-repo.test.ts
- Test: src/services/repository/local-character-repo.test.ts
- Test: src/lib/character-exchange/parse.test.ts

- [ ] RED: Rodar npm run type após as tarefas anteriores e registrar cada construtor listado que ainda não fornece advantages; adicionar teste de criação/edição que parte de documento novo e mantém advantages: [] até o usuário inserir uma vantagem.
- [ ] GREEN: Ajustar defaults em um único ponto de criação/hidratação, atualizar mocks/fixtures e garantir que personagens antigos, novos e importados tenham a mesma forma em memória. Se a tela de personagem continuar classificando recursos não implementados, não anunciar uma página de vantagens que não existe.
- [ ] REFACTOR: Remover defaults duplicados somente quando o typecheck e os testes demonstrarem que a fonte central cobre todos os consumidores; não reformatar arquivos sem relação.
- [ ] Executar npm test -- --run nos testes afetados e npm run type.
- [ ] Commit: refactor(character): align sheet fixtures with economy model.

## Task 8: Validação final, documentação de investigação e revisão

**Files:**
- Modify: /Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md
- Modify: /Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md
- Modify: /Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/03 Gaps - Economia, Vantagens e Avanço.md
- Modify: /Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md

- [ ] Executar a sequência completa: npm run type, npm run lint, npm test -- --run, npm run build.
- [ ] Verificar a saída do build sem Firebase configurado, o parse/import de pack v1 e v2, a tela de status com ficha legada, uma vantagem desconhecida e saldo negativo.
- [ ] Fazer revisão de diff procurando fórmulas duplicadas, dependências circulares, campos descartados, texto extenso derivado do livro e mudanças fora do escopo.
- [ ] Atualizar as notas Obsidian com evidência observada no código/testes, links para a especificação e o backlog, distinguindo regra do livro, comportamento implementado, inferência e gap restante. Registrar que mecânicas especiais de vantagens ainda são apenas catalogadas quando não houver motor correspondente.
- [ ] Rodar git diff --check, revisar status, e confirmar que todos os commits da implementação são pequenos, nomeados por Conventional Commits e que nenhum segredo/arquivo temporário entrou no repositório.
- [ ] Solicitar revisão de código com superpowers:requesting-code-review antes de declarar a fatia pronta.

## Definition of Done

- Uma ficha nova ou legada consegue editar vantagens, calcular seu custo e visualizar saldo/violações sem fórmulas duplicadas na UI.
- PL10 sem pontos extras produz orçamento inicial de 150 PP; vantagens entram no total a 1 PP por grau.
- Limites de defesa, perícia e poderes são avaliados conjuntamente, usando o alcance efetivo configurado no poder.
- Vantagens desconhecidas são preservadas e sinalizadas; dados futuros são rejeitados; packs v1 migram para v2 sem perda de campos.
- O template para IA explica o formato de forma operacional, estruturada e expansível, com exemplos válidos.
- Typecheck, lint, suíte Vitest e build passam; qualquer limitação real permanece documentada nas notas Obsidian e no relatório final.
