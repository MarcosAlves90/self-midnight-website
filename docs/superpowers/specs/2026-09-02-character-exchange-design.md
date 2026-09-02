# Importação e exportação de fichas — Especificação

**Status:** aprovada em conversa; aguardando revisão do documento antes da implementação

**Data:** 2026-09-02

## Objetivo

Permitir que a galeria de fichas exporte uma ficha ou um conjunto de fichas em um arquivo estruturado, legível por humanos e agentes de IA, e que importe o mesmo formato por upload de arquivo ou código colado. O formato deve ser pequeno, independente do Firebase e evoluir por migrações sem invalidar arquivos de versões anteriores.

## Decisões de produto

- Exportação individual e em lote são suportadas.
- A exportação individual fica disponível em cada card de personagem.
- A exportação em lote fica disponível nas ações da galeria e inclui as fichas do contexto atual.
- A importação sempre cria novas fichas.
- `id`, `userId`, `createdAt`, `updatedAt`, `version` e `adminHidden` externos nunca são reutilizados.
- O arquivo pode recriar a hierarquia de pastas necessária para as fichas importadas.
- Todo o conteúdo é validado antes da primeira operação de persistência.
- Um lote com erro de validação é rejeitado integralmente e não cria fichas.
- Imagens são transportadas somente como URL em `identity.profileImage`, acompanhada opcionalmente de `identity.imagePosition`; binários não fazem parte do formato.
- A galeria oferece um modelo estruturado para download, destinado ao preenchimento por agentes de IA.

## Não objetivos

- Sincronizar uma ficha importada com a ficha original.
- Sobrescrever ou atualizar fichas existentes por meio de importação.
- Embutir arquivos binários, credenciais, dados de usuário ou referências dependentes do Firebase.
- Criar um editor genérico de JSON fora do fluxo de importação.

## Formato externo v1

O formato canônico é JSON UTF-8, formatado com indentação de dois espaços:

```json
{
  "format": "midnight.character-pack",
  "version": 1,
  "meta": {
    "title": "Fichas de exemplo",
    "description": "Opcional; editável por humanos e agentes de IA"
  },
  "folders": [
    {
      "key": "folder-1",
      "name": "Vigilantes",
      "parentKey": null
    }
  ],
  "characters": [
    {
      "folderKey": "folder-1",
      "identity": {
        "name": "Nome civil",
        "heroName": "Codinome",
        "alternateIdentity": "",
        "gender": "",
        "age": "",
        "height": "",
        "weight": "",
        "eyes": "",
        "hair": "",
        "groupAffiliation": "",
        "baseOfOperations": "",
        "powerOrigin": "",
        "motivation": "",
        "placeOfBirth": "",
        "occupation": "",
        "favoriteColor": "#1e3a8a",
        "profileImage": "",
        "imagePosition": 50,
        "history": "",
        "complications": [
          {
            "name": "",
            "description": ""
          }
        ]
      },
      "attributes": {
        "FOR": 0,
        "VIG": 0
      },
      "skills": [
        {
          "id": "ACRO",
          "value": 0,
          "others": 0
        }
      ],
      "powers": [],
      "status": {
        "powerLevel": 10,
        "extraPoints": 0
      },
      "defenses": {
        "aparar": 0,
        "esquiva": 0,
        "fortitude": 0,
        "resistencia": 0,
        "vontade": 0
      },
      "customDescriptors": []
    }
  ]
}
```

### Envelope

- `format` é obrigatório e deve ser exatamente `midnight.character-pack`.
- `version` é obrigatório, inteiro positivo e representa a versão do formato externo, não a versão de concorrência interna da ficha.
- `meta` é opcional e não participa da criação da ficha; campos desconhecidos dentro dele são preservados apenas durante a sessão de importação.
- `folders` e `characters` são obrigatórios e arrays; `characters` deve conter pelo menos um personagem e `folders` pode ser vazio. Um arquivo individual usa um personagem e, quando necessário, seus ancestrais de pasta.
- `folders[].key` é uma referência local ao arquivo. Não é um ID do banco e nunca é persistida como ID real.
- `folders[].parentKey` aponta para outra chave local ou é `null`.
- `characters[].folderKey` é opcional; quando ausente, a ficha fica sem pasta.

### Dados portáveis da ficha

- `identity` contém os campos editáveis de `IdentityData`. `complications` usa apenas `name` e `description`; IDs internos são descartados.
- `attributes` é um mapa `id -> number`. A definição, nome, cor, bônus e descrição vêm da versão atual da plataforma. O exportador omite valores padrão zero quando isso não altera o resultado; o importador completa os atributos conhecidos com os padrões atuais.
- `skills` contém apenas entradas personalizadas. Cada entrada usa `id`, `value`, `others` e, quando aplicável, `parentId` e `specialization`. Metadados estáticos da perícia não são duplicados.
- `powers` preserva o conteúdo necessário para reconstruir poderes, efeitos, opções, modificadores, alternativas, descritores, notas e referências de imagem. IDs presentes dentro desse bloco são chaves locais do arquivo; o importador gera IDs novos e reescreve referências internas.
- `status`, `defenses` e `customDescriptors` preservam os valores editáveis atuais. Campos opcionais desconhecidos de `status` podem ser aceitos como extensões compatíveis com a versão.

## Compatibilidade e migrações

O módulo de intercâmbio mantém uma constante `CURRENT_CHARACTER_PACK_VERSION` e uma cadeia explícita de migrações:

```text
JSON bruto -> parse seguro -> validação estrutural -> migrate(version, current) -> ImportPlan
```

- Um arquivo de versão anterior é migrado passo a passo até a versão atual antes da validação de domínio.
- Um arquivo de versão futura é rejeitado sem gravar dados, com mensagem informando a versão encontrada e a versão suportada.
- Campos desconhecidos não substituem campos conhecidos nem alteram decisões de segurança. Eles podem ser ignorados quando não forem parte de `extensions`.
- Cada nova versão deve ter uma função de migração determinística e testes de fixture da versão anterior.
- O formato não usa IDs do banco, timestamps ou propriedades derivadas como contrato público; mudanças internas nesses campos não quebram arquivos exportados.

## Validação e segurança

O parser recebe texto, remove BOM e espaços externos e aceita JSON puro. Para facilitar o uso com agentes de IA, também aceita um único bloco Markdown cercado por `````json`` e `````; qualquer texto adicional é rejeitado.

O validador deve rejeitar, antes da persistência:

- JSON inválido, envelope ausente ou `format` incorreto;
- versão ausente, não positiva ou maior que a suportada;
- arrays ausentes ou vazios quando o formato exigir pelo menos uma ficha;
- nomes civis ou codinomes vazios;
- tipos incompatíveis, números não finitos ou valores fora dos limites de entrada da plataforma;
- IDs de atributos/perícias desconhecidos, referências de pasta inexistentes ou ciclos na árvore de pastas;
- chaves locais duplicadas;
- payloads de poder cuja referência interna não possa ser reconstruída;
- URLs de imagem que não sejam `http` ou `https`.

O resultado da validação deve conter erros com caminhos como `characters[0].identity.heroName` e uma representação pronta para a UI. Nenhuma função de persistência é chamada enquanto o `ImportPlan` não estiver válido.

O executor do plano cria IDs e datas no repositório configurado. A operação deve ser transacional no adaptador de persistência: no Firebase, usa uma operação em lote; no repositório local, constrói o próximo estado e publica listeners somente depois de todas as entidades terem sido preparadas. Falha de infraestrutura deve deixar claro que nenhum plano parcialmente validado foi aceito e não deve repetir automaticamente a operação.

## Fluxos da galeria

### Exportação

- O card de cada ficha oferece `Exportar ficha`.
- As ações da galeria oferecem `Exportar galeria` para todas as fichas do contexto ativo, incluindo pastas vazias e a hierarquia necessária.
- O download usa `Blob`, `application/json;charset=utf-8` e nome determinístico legível, por exemplo `midnight-fichas-2026-09-02.json`.
- O conteúdo exportado é sempre o formato canônico, com indentação de dois espaços e sem dados de runtime.

### Importação

- A galeria oferece `Importar fichas` em um diálogo dedicado.
- O diálogo possui um campo de arquivo que aceita `.json` e um textarea para colar o código; ambos alimentam o mesmo parser.
- Após a leitura, o diálogo exibe quantidade de fichas, pastas e eventuais erros antes de habilitar `Importar`.
- O fechamento ou a troca de fonte limpa o conteúdo pendente e não cria dados.
- Após uma importação válida, o fluxo mostra o resultado, atualiza a galeria pelos listeners existentes e não navega automaticamente para uma ficha específica.
- O mesmo diálogo oferece `Baixar modelo para IA`, gerado pelo módulo de template e validado como fixture do formato.

## Separação de responsabilidades

O intercâmbio será implementado em módulos puros, sem imports de React, Firebase ou `window`:

- `format.ts`: tipos portáveis, constantes e versão atual;
- `export.ts`: conversão de `CharacterDocument`/pastas para o formato externo;
- `parse.ts`: parse, normalização de cercas Markdown e erros de sintaxe;
- `validate.ts`: validação estrutural e de domínio;
- `migrations.ts`: migrações entre versões;
- `import.ts`: construção do `ImportPlan`, remapeamento de IDs e execução por uma porta de persistência;
- `template.ts`: geração do arquivo de exemplo para IA.

A UI da galeria apenas seleciona a origem/destino e apresenta estados. A persistência recebe um plano já validado e continua usando a abstração de repositório, permitindo que Firebase e o modo local mantenham o mesmo comportamento.

## Testes de aceitação

- Exportar uma ficha produz um pacote v1 com um personagem e sem `id`, `userId`, timestamps ou `adminHidden`.
- Exportar um lote preserva todos os personagens e a árvore de pastas necessária.
- Importar o resultado de uma exportação cria novas fichas equivalentes, com novos IDs e datas locais.
- Importar por upload e por texto colado usa o mesmo resultado.
- Um JSON inválido, uma versão futura ou um campo obrigatório inválido não cria nenhuma ficha.
- A importação recria pastas em ordem pai-filho e vincula corretamente cada ficha.
- Poderes com referências internas continuam íntegros após o remapeamento de IDs.
- O modelo para IA contém o envelope, campos editáveis e instruções suficientes para ser preenchido sem conhecer o código interno.
- Uma fixture de versão anterior é migrada e importada sem alteração manual.
- O repositório local e o Firebase expõem o mesmo resultado observável para exportação/importação.
