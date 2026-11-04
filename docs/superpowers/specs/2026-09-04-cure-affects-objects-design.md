# Design — Afeta Objetos em Cura

**Data:** 2026-09-04  
**Status:** concluído  
**Escopo:** permitir que Healing trate dano de participantes explicitamente
marcados como objetos não vivos.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, *Mutants & Masterminds Deluxe Hero's
  Handbook*, Cap. 5, p. 103: Affects Objects permite que Healing trate dano em
  sujeitos não vivos; a checagem usa a pior condição de Dano do sujeito como
  normalmente.

## Problema

O estado de sessão representa todos os alvos como participantes sem distinguir
personagens de objetos. Com isso, o motor não consegue exigir o extra `afeta-
objetos` nem impedir que Cura trate objetos por acidente.

## Decisão

- Adicionar `kind?: "character" | "object"` ao estado de participante. A
  ausência do campo preserva o significado legado de personagem.
- Adicionar o evento explícito `register-participant` para declarar o tipo
  antes ou depois de criar um participante implícito; o mesmo tipo é idempotente
  e uma troca de tipo é rejeitada.
- Expor `getSessionParticipantKind`, tratando ausência como `character`.
- Cura comum, Área, À Distância, Percepção e as operações de Estabilizar exigem
  `afeta-objetos` quando o alvo registrado é `object`; a rejeição ocorre antes
  de rolagem, toque, ação ou remoção.
- A condição/ledger de Dano permanece compartilhada: o extra autoriza o acesso
  ao mesmo estado, sem criar uma segunda regra de recuperação.

## Validação

- RED reproduziu seis bypasses nos caminhos de Cura e Estabilizar.
- GREEN passou 123 testes focados e a suíte completa passou com 144 arquivos e
  1042 testes.
- `npm run type`, `npm run lint`, `npm run build` e `git diff --check` passaram;
  o lint mantém quatro avisos preexistentes fora desta fatia.

## Fora de escopo

- Produção automática de dano em objetos, Toughness de objetos, geometria,
  alcance, UI, importação/exportação, histórico e persistência.
- Inferência de que um ID, label, descritor ou condição torna o alvo um objeto.
- Alteração de semântica de efeitos que não sejam Healing.
