# Ataque Poderoso em Aflição Multiattack/Split — decisão Midnight

Status: decisão de produto para a fatia POLIS `power-attack-affliction-multisplit`; não é RAW confirmado.
Baseline POLIS v8: `876f7efdaf446b0d168894f5d1aa6703ed5214a2` (`release/general`), árvore `735e1a754b8f1695949f2c0c6ff829f881ed3852`.

## Canon e limite

O Deluxe Hero’s Handbook descreve Ataque Poderoso (pp. 139 e 250), Aflição (pp. 149–150), Multiattack (p. 195) e Split (p. 196) separadamente. Aflição usa rank para resistência/recuperação; Multiattack mantém penalidade separada por quantidade de alvos; Split compartilha um check e distribui ranks positivos. As passagens consultadas não determinam a composição exata Ataque Poderoso + Aflição + Multiattack/Split. O comportamento abaixo é decisão do produto Midnight, não afirmação de regra publicada.

Pesquisa auditável: `/Users/marcos.lopes/.hermes/profiles/mariupol/archive/midnight-power-attack-affliction-multisplit-2026-10-04/research/affliction-multisplit-audit.md`; extratos literais e ledger de citações ficam no mesmo diretório `research/`.

## Composição escolhida

- **Multiattack:** escolher/derivar um N para a ação toda. O servidor calcula o bônus pré-penalidade por alvo a partir da habilidade, modifiers de sessão (incluindo condições, habilidades enfraquecidas e modifiers temporários aplicáveis) e Aid aplicável; cada modifier entra uma vez no cap e no check real. N é limitado pelo menor bônus, pelo limite 2/5 de Ataque Poderoso e pelo rank-base R. Aplicar −N e, separadamente, o redutor Multiattack igual ao número total de alvos a cada check. Cada acerto aplica Aflição no rank R+N, usando esse rank para CD/resistência e recuperação por alvo.
- **Split:** calcular R+N uma vez antes da alocação. As parcelas de cada alvo são inteiros positivos e somam exatamente R+N; N não é repetido em cada parcela. A jogada compartilhada usa as condições, habilidades enfraquecidas e todos os modifiers temporários/Aid aplicáveis ao primeiro alvo, derivados do SessionState server-owned e incluídos uma vez. Cada parcela define o rank e a CD/recuperação daquele alvo; quantidade de alvos ≤ min(Split rank+1, R+N).
- **Estado:** N omitido reutiliza a postura ativa turn-scoped. Postura persistida corrupta, conflito, N inválido ou alocação inconsistente rejeita antes de rolar, gastar ação, consumir modifiers/Aid ou gravar. D20 é solicitado lazily e reutilizado em retries de transação. As restrições existentes de ataque para Destreza ausente e Luta ausente/debilitada são aplicadas pela faixa resolvida antes de qualquer consumo/rolagem; postura permanece até o próximo turno do ator.
- **Autoridade:** cliente envia apenas N opcional e seleções de alvos/alocação já existentes. Habilidade, vantagem, modifiers, Aid, defesas, ranks efetivos, estágios, resistência e recuperação vêm do estado de servidor.
- **Compatibilidade:** sem migração ou novo campo persistido; requests antigos sem N continuam no rank R. Aflição direta e modos/modifiers não suportados permanecem inalterados.

## Limites

Não expandir para Área, Teleguiado, Efeito Secundário, Progressiva, Concentração, Cumulativa, Condição Extra, Grau Limitado, Recuperação Instantânea, Sono, equipe ou outras famílias. A UI apresenta uma composição explícita, mas o servidor revalida todos os valores. Teste estrutural, Firebase simulado e gates desabilitados não são E2E real.
