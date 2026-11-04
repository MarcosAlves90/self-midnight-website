# Design: perfis operacionais de arma e armadura

## Contexto

O contrato de `CharacterAsset` já representa equipamento comum e dispositivos,
mas ainda não distingue um item que participa de uma ação de combate. O livro
em inglês descreve armas por categoria, efeito, crítico e custo (Cap. 7,
pp. 216–219) e armaduras por categoria, efeito e custo; armadura fornece
Protection e escudos fornecem bônus de defesas ativas (Cap. 7, p. 220).

## Decisão

Adicionar um campo opcional `profile` somente para assets `equipment`:

- `kind: "weapon"` contém `category` (`melee` ou `ranged`), um efeito
  referencial com `effectId`, `rank`, descritores opcionais e
  `strengthBased` opcional, além de `criticalRange`.
- `kind: "armor"` contém `category` (`archaic`, `modern` ou `shield`),
  `protectionRank` e/ou `activeDefenseBonus`, `impervious` opcional e
  `limitedTo` opcional.
- Device continua tendo poderes como fonte de verdade e não pode declarar o
  perfil operacional, evitando duplicar o efeito de `linkedPowerIds`.

`effectId` é uma referência textual estável, não uma execução de efeito. A
fatia não resolve ataque, defesa, stacking, PL, alcance, munição ou dano.

## Invariantes

- O perfil é opcional para manter documentos legados válidos.
- `criticalRange` é inteiro entre 1 e 20.
- Rank, Protection e bônus de defesa são inteiros não negativos.
- Weapon effect id e descritores são textos não vazios; descritores não se
  repetem.
- Armadura não pode ser um perfil vazio: categoria `shield` exige bônus de
  defesa ativa; `archaic`/`modern` exigem Protection.
- `impervious` requer Protection; `limitedTo`, quando presente, não é vazio.

## Fora de escopo

- Resolver de ataque, salvamento ou resistência.
- Aplicar bônus ao personagem ou às defesas.
- Catálogo de armas/armaduras, UI, sessão, journal e Firebase.
- Veículos, quartéis-generais e construtos.

## Compatibilidade e intercâmbio

O campo será transportado por export/import como parte do asset. O validador do
pack rejeitará perfis malformados e manterá o contrato `version: 2`; como o
campo é opcional, packs antigos continuam aceitos.

## Fonte primária

- PDF inglês, Cap. 7, p. 216: armas corpo a corpo têm efeito,
  normalmente Strength-based Damage.
- PDF inglês, Cap. 7, p. 218: armas à distância também têm categoria, efeito,
  crítico e custo; armas arremessadas podem ser Strength-based.
- PDF inglês, Cap. 7, p. 220: categorias de armadura, Protection, escudos e
  custo; bônus de armadura não se acumulam por inferência nesta fatia.
