# Skill Mastery contextual — Design

## Objetivo

Aplicar a política de Skill Mastery a uma ficha real, compondo a perícia com
atributo, graduações, outros e circunstâncias antes do teste de rotina.

## Escopo

- receber uma `CharacterSkillCheckRequest` e IDs dominados explícitos;
- reutilizar `buildCharacterSkillCheckRequest`;
- delegar autorização ao `resolveSkillMasteryCheck`;
- preservar a request contextual e o resultado identificável.

## Fora de escopo

- interpretar `AdvantageInstance.extension`;
- escolher perícias dominadas ou validar a edição da vantagem;
- decidir pressão narrativa, custo de recurso ou UI;
- persistir uso ou alterar ficha/sessão.

## Invariantes

- composição contextual é a mesma da rolagem normal;
- perícia não dominada falha antes de qualquer resolução;
- d20 efetivo é 10 e não há aleatoriedade;
- treinamento e referências da ficha continuam validados;
- nenhuma ficha ou lista de IDs é mutada.
