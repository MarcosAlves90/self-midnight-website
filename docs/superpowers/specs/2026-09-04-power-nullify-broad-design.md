# Power Nullify Broad Design

**Data:** 2026-09-04  
**Fonte normativa:** Mutants & Masterminds Deluxe Hero's Handbook, PDF
primário em inglês, Cap. 6, p. 173.

## Regra coberta

O extra `Broad` permite que Nulificar contra-ataque efeitos de um descritor
particularmente amplo, como mágico, mutante ou tecnológico. O livro informa
que o extra depende da permissão do mestre e dos efeitos disponíveis na série;
seu custo é +1 por graduação.

## Decisão de modelagem

O domínio não vai criar uma hierarquia universal entre descritores. A
permissão do mestre será uma entrada explícita e serializável do uso:

```ts
{
  descriptor: "magia",
  effectIds: ["escudo-de-fogo", "rajada-magica"]
}
```

Essa autorização fica limitada a um descritor que o poder declara e a IDs de
efeitos aprovados pelo caller. Um alvo que já compartilha o descritor exato
continua seguindo o fluxo normal; somente a extensão da interseção exige
`amplo` e autorização explícita.

## Contrato

`PowerNullifyUseRequest` e `PowerNullifySimultaneousUseRequest` aceitam
`broadAuthorization` opcional:

- `descriptor` não vazio e pertencente aos descritores declarados pelo poder;
- `effectIds` não vazios, únicos e não vazam escopo para outros efeitos;
- alvo com descritor incompatível só passa quando o poder possui `amplo` para
  `nulificar` e o ID está na autorização;
- alvo sem descritor, Inato, perfil incompatível ou autorização inválida falha
  antes da rolagem;
- a autorização é reutilizada para cada alvo da operação Simultaneous, sem
  alterar a semântica de um ataque e de uma oposição por efeito.

O resultado continua puro e não desliga efeitos. A autorização representa uma
decisão externa do mestre/adapter; o domínio apenas valida seu vínculo e
aplica o escopo informado.

## Limites

Não há inferência de que `fogo` pertence a `magia`, nem descoberta automática
dos efeitos existentes na campanha. Área, Precise, Randomize, geometria,
persistência, replay, auditoria e UI ficam fora desta fatia.

## TDD

Casos obrigatórios:

- sem `amplo`, descritor incompatível continua falhando;
- `amplo` sem autorização falha antes do ataque;
- autorização com descritor não declarado, IDs vazios ou duplicados falha;
- autorização fora da lista de IDs falha;
- autorização válida permite alvo incompatível no uso singular e plural;
- alvo com descritor exato não exige autorização adicional;
- Inato, alvo sem descritor, miss, oposição, resultados mistos e imutabilidade
  permanecem protegidos.
