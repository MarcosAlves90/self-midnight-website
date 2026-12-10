import {
  CHARACTER_PACK_FORMAT,
  CURRENT_CHARACTER_PACK_VERSION,
} from "./constants";
import type {
  CharacterPack,
  CharacterPackAiGuide,
  CharacterPackGuideEntry,
} from "./types";
import { advantageCatalog } from "@/modules/advantages";

const offlineAdvantageCatalog = Object.fromEntries(
  Object.entries(advantageCatalog).filter(
    (entry): entry is [string, NonNullable<(typeof entry)[1]>] =>
      entry[1] !== undefined,
  ),
);

const guideEntry = (
  description: string,
  options: Partial<Omit<CharacterPackGuideEntry, "description">> = {},
): CharacterPackGuideEntry => ({
  type: options.type ?? "object",
  description,
  ...options,
});

const exampleIdentity = {
  name: "Aline Duarte",
  heroName: "Sentinela",
  alternateIdentity: "",
  gender: "Mulher",
  age: "28",
  height: "1,72 m",
  weight: "65 kg",
  eyes: "Castanhos",
  hair: "Pretos",
  groupAffiliation: "Guardiões da Aurora",
  baseOfOperations: "São Paulo",
  powerOrigin: "Tecnologia experimental",
  motivation: "Proteger pessoas vulneráveis",
  placeOfBirth: "Campinas, SP",
  occupation: "Engenheira",
  favoriteColor: "Azul",
  profileImage: "https://images.example.com/aline-duarte.png",
  imagePosition: 50,
  history: "Aline desenvolveu um exotraje para resgates urbanos.",
  complications: [
    {
      name: "Identidade secreta",
      description: "Precisa proteger sua família.",
    },
  ],
};

const minimalExample = {
  format: CHARACTER_PACK_FORMAT,
  version: CURRENT_CHARACTER_PACK_VERSION,
  folders: [],
  characters: [
    {
      identity: exampleIdentity,
      attributes: {
        FOR: 2,
        VIG: 2,
        AGI: 3,
        DES: 3,
        LUT: 2,
        INT: 4,
        PRO: 3,
        PRE: 3,
      },
      skills: [
        { id: "ACRO", value: 4, others: 0 },
        { id: "INVESTIGACAO", value: 6, others: 0 },
      ],
      powers: [],
      advantages: [],
      status: { powerLevel: 10, extraPoints: 0 },
      defenses: {
        aparar: 2,
        esquiva: 3,
        fortitude: 2,
        resistencia: 2,
        vontade: 3,
      },
      customDescriptors: ["Exotraje", "Treinamento tático"],
    },
  ],
};

const powerExample = {
  ...minimalExample,
  characters: [
    {
      ...minimalExample.characters[0],
      powers: [
        {
          id: "power-1",
          name: "Rajada ígnea",
          rank: 5,
          descriptors: ["fogo", "energia"],
          effects: [
            {
              id: "effect-1",
              name: "Dano",
              baseCost: 2,
              description: "Causa dano à distância.",
              category: "ataque",
              action: "padrao",
              range: "distancia",
              duration: "instantaneo",
            },
          ],
          modifiers: [
            {
              id: "modifier-1",
              modifierId: "modifier-1",
              modifier: {
                id: "modifier-1",
                name: "Penetrante",
                type: "extra",
                costPerRank: 1,
                description: "Melhora a capacidade de atravessar resistência.",
              },
              appliesTo: ["effect-1"],
            },
          ],
          effectOptions: { "effect-1": { rank: 5, ppCost: 10 } },
          notes: "Descreva aqui limitações narrativas ou regras especiais.",
        },
      ],
      assets: [
        {
          id: "device-1",
          name: "Exotraje de resgate",
          kind: "device",
          pointCost: 4,
          linkedPowerIds: ["power-1"],
          descriptors: ["tecnologia", "resgate"],
          notes:
            "O dispositivo concede os poderes vinculados; o custo dos poderes continua em powers.",
        },
        {
          id: "equipment-1",
          name: "Kit médico",
          kind: "equipment",
          pointCost: 3,
          profile: {
            kind: "armor",
            category: "modern",
            protectionRank: 2,
            limitedTo: "balístico",
          },
          notes:
            "Este custo é abatido do orçamento de Equipment: ranks da vantagem equipamento × 5.",
        },
        {
          id: "headquarters-1",
          name: "Base dos Guardiões",
          kind: "equipment",
          pointCost: 5,
          profile: {
            kind: "headquarters",
            size: "large",
            toughness: 8,
            features: ["laboratório", "sistema de segurança"],
          },
          notes:
            "Ficha declarativa de base: permissões, compartilhamento e dano são decididos fora deste perfil.",
        },
      ],
    },
  ],
};

const folderedExample = {
  ...minimalExample,
  folders: [
    { key: "jogadores", name: "Personagens dos jogadores", parentKey: null },
    { key: "jogadores-grupo-a", name: "Grupo A", parentKey: "jogadores" },
  ],
  characters: minimalExample.characters.map((character) => ({
    ...character,
    folderKey: "jogadores-grupo-a",
  })),
};

const constructExample = {
  ...minimalExample,
  characters: [
    {
      ...minimalExample.characters[0],
      identity: {
        ...exampleIdentity,
        name: "Autômato da Aurora",
        heroName: "Sentinela Mecânica",
        powerOrigin: "Engenharia artificial",
      },
      constructProfile: {
        kind: "construct" as const,
        absentAbilities: "intellect-presence" as const,
        noStamina: true as const,
        fortitudeImmunity: true as const,
      },
    },
  ],
};

const CHARACTER_PACK_AI_GUIDE: CharacterPackAiGuide = {
  role: "Você é um editor de fichas para a plataforma Midnight. Gere dados de personagens compatíveis com o formato midnight.character-pack.",
  objective:
    "Transformar uma descrição de personagem em uma ou mais fichas completas, importáveis e legíveis por humanos, preservando as regras e os identificadores definidos neste guia.",
  workflow: [
    "1. Comece pelo JSON do modelo e preserve exatamente os campos format e version.",
    "2. Decida se haverá pastas. Cada pasta recebe uma key estável, sem espaços ou acentos, e parentKey aponta para a key da pasta pai ou é null.",
    "3. Para cada personagem, preencha identity. name e heroName são obrigatórios; os demais campos de texto podem ser vazios quando a informação não existir.",
    "4. Preencha attributes usando os IDs oficiais (FOR, VIG, AGI, DES, LUT, INT, PRO e PRE). Informe somente o valor numérico de cada atributo.",
    "5. Preencha skills usando os IDs oficiais. Para uma especialização, use um ID próprio, parentId com o ID da perícia-modelo e specialization com o nome da especialização.",
    "6. Modele cada poder com um id local único, effects, modifiers, descriptors e rank. Use effectOptions para graduações e opções, e effectDescriptors para descritores exclusivos de um efeito.",
    "7. Se a ficha tiver bens, use assets. equipment representa equipamento comum e consome o orçamento de ranks da vantagem equipamento × 5; device representa um dispositivo e deve apontar para pelo menos um poder existente em powers por linkedPowerIds.",
    "8. Preencha status, defenses e customDescriptors. Inclua defenses mesmo que todos os valores sejam zero para deixar a intenção explícita.",
    "9. Valide referências: todo folderKey deve existir em folders; todo parentKey deve existir em folders; todo appliesTo e toda chave de effectOptions deve apontar para um efeito do mesmo poder; todo linkedPowerIds deve apontar para um poder do personagem.",
    "10. Vantagens usam advantageId oficial, id de instância estável, ranks inteiro e notes opcional; use extension nomeada somente para conteúdo de campanha.",
    "11. Para Capanga/Minion use advantageId capanga: cada graduação reserva 15 pontos de poder para um minion independente. Para Sidekick use advantageId sidekick: cada graduação reserva 5 pontos de poder para um personagem independente, sempre abaixo do proprietário. O catálogo não fixa um maxRanks de livro; limites de PL e a ficha vinculada ainda dependem de implementação futura.",
    "12. Para um Construct, use constructProfile com kind construct, absentAbilities intellect-presence ou strength-agility, noStamina true e fortitudeImmunity true. restoredAbilities pode listar habilidades distintas do par original; declare a graduação comprada em attributes. Nunca inclua Vigor.",
    "13. Remova comentários, markdown e texto fora do objeto. A resposta final deve ser somente um JSON válido pronto para colar no importador.",
  ],
  rules: [
    "Retorne somente JSON; não envolva o conteúdo em ```json e não inclua explicações antes ou depois.",
    "Não invente nem copie dados de runtime: não envie id de personagem, userId, folderId, createdAt, updatedAt, version numérica de sincronização ou adminHidden.",
    "format deve ser midnight.character-pack e version deve ser 2. Não altere esses valores ao preencher o modelo.",
    "IDs de pasta, poder, efeito e modificador são referências locais do arquivo. Eles podem ser criados pela IA, mas devem ser únicos dentro do escopo e permanecer consistentes nas referências.",
    "Use somente URLs HTTP ou HTTPS em identity.profileImage e power.image.url. Para não usar imagem, remova profileImage em vez de usar caminho local, data URL ou arquivo do computador.",
    "imagePosition é opcional e representa uma porcentagem de 0 a 100 para o recorte vertical da imagem do personagem.",
    "Não transforme números em strings. attributes, valores de skills, rank, baseCost, costPerRank e defenses devem ser números.",
    "assets é opcional. Cada item precisa de id, name, kind (equipment ou device) e pointCost inteiro não negativo. equipment não pode usar linkedPowerIds; device precisa de linkedPowerIds não vazio e cada ID deve existir em powers.",
    "Para assets do tipo equipment, pointCost é gasto do orçamento de equipamento (ranks da vantagem equipamento × 5). Para device, pointCost documenta o custo do dispositivo e não substitui o custo dos poderes vinculados em powers.",
    "Não confunda Capanga/Sidekick do catálogo com o efeito Invocar: Summon tem duração sustentada e orçamento próprio de 15 pontos por graduação do efeito; essa distinção é documental até existir um runtime de entidades.",
    "profile é opcional e só pode aparecer em equipment. Use kind weapon para registrar categoria melee/ranged, effect (effectId, rank, descritores opcionais e strengthBased opcional) e criticalRange de 1 a 20; use kind armor para registrar categoria archaic/modern/shield e Protection ou bônus de defesa ativa; use kind vehicle para registrar movimento e traços explícitos; use kind headquarters para registrar size, toughness e features. O perfil documenta o item e não executa ataque, defesa, stacking, PL ou permissões de campanha.",
    "Para um veículo, use profile.kind vehicle, size medium/large/huge/gargantuan/colossal/awesome, Strength, Defense e Toughness coerentes com as bases do tamanho, e ao menos um modo em speed com effectId e rank. Features são nomes informativos únicos; perseguições, controle, dano e custo continuam fora do perfil.",
    "Para um quartel-general, use profile.kind headquarters, size miniscule/fine/diminutive/tiny/small/medium/large/huge/gargantuan/colossal/awesome, toughness 6 ou um valor maior em incrementos de 2 e features com nomes únicos. O PDF define Small/Toughness 6 como base, +1 ponto por categoria de tamanho e +1 ponto por +2 Toughness/Feature; pointCost continua explícito no asset. Não modele aqui permissões, compartilhamento, Alternate Headquarters, dano ou efeitos de Features.",
    "Para um Construct, adicione constructProfile somente quando a ficha representar um personagem completo desse tipo. absentAbilities declara o par originalmente ausente: intellect-presence (automaton) ou strength-agility (immobile-intellect). noStamina e fortitudeImmunity devem ser true. A recompra opcional parte de −5 e custa 2 PP por graduação.",
    "Não acrescente perícias arbitrárias à lista principal: use os IDs oficiais descritos no guia. Perícias personalizadas devem ser especializações com parentId e specialization.",
    "Uma perícia ausente equivale a valor 0 na importação. Ainda assim, inclua as perícias relevantes para tornar o arquivo claro para uma pessoa.",
    "Em modifiers, modifierId deve ser igual a modifier.id. Use appliesTo somente com IDs presentes em effects; omita-o quando o modificador vale para o poder inteiro.",
    "Para um efeito que exige teste de ataque, effectOptions[effectId].attackProfileSkillId pode apontar para o ID da especialização de combate apropriada na ficha. Use null para declarar ataque sem especialização; omita quando não souber. Não use bônus de ataque numérico nem invente uma especialização.",
    "Em effectOptions, cada chave deve ser um ID presente em effects. alternatives usa recursivamente a mesma estrutura de Power e pode ser omitido.",
    "Mantenha campos desconhecidos em extensions para futuras versões, sem sobrescrever campos oficiais. A plataforma migra versões antigas quando houver uma migração disponível.",
    "Não inclua meta.aiGuide no arquivo final se estiver gerando uma ficha a partir deste modelo; ele é documentação e é ignorado na criação da ficha.",
  ],
  fieldReference: {
    format: guideEntry(
      "Identificador fixo do formato. Deve ser exatamente midnight.character-pack.",
      { required: true, example: '"midnight.character-pack"' },
    ),
    version: guideEntry(
      "Versão do contrato do arquivo. O modelo atual usa o número 2.",
      { required: true, example: "2" },
    ),
    meta: guideEntry(
      "Metadados opcionais para humanos e agentes. template identifica o arquivo de modelo; aiGuide documenta o contrato e não vira conteúdo da ficha.",
      {
        example: '{ "title": "Meu pacote" }',
        fields: {
          title: guideEntry("Título legível do pacote.", {
            type: "string",
            example: '"Personagens da campanha"',
          }),
          description: guideEntry("Descrição livre do pacote.", {
            type: "string",
          }),
          template: guideEntry(
            "Use true somente em modelos distribuídos para preenchimento.",
            { type: "boolean", example: "true" },
          ),
          aiGuide: guideEntry(
            "Guia estruturado para agentes que precisam produzir ou editar o arquivo.",
            { type: "object" },
          ),
        },
      },
    ),
    folders: guideEntry(
      "Lista de pastas. Pode ser vazia. A ordem não importa, mas parentKey deve apontar para uma pasta existente.",
      {
        required: true,
        example: '[{ "key": "aliados", "name": "Aliados", "parentKey": null }]',
        fields: {
          key: guideEntry(
            "Identificador local estável da pasta. Use letras, números, hífen ou underscore; não o ID interno do banco.",
            { type: "string", required: true, example: '"aliados"' },
          ),
          name: guideEntry("Nome exibido da pasta.", {
            type: "string",
            required: true,
            example: '"Aliados"',
          }),
          parentKey: guideEntry(
            "Key da pasta pai ou null para uma pasta na raiz.",
            { type: "string|null", required: true, example: "null" },
          ),
        },
      },
    ),
    characters: guideEntry(
      "Lista de personagens a importar. Deve conter ao menos um item.",
      {
        required: true,
        example:
          '[{ "identity": { "name": "Aline Duarte", "heroName": "Sentinela" } }]',
        fields: {
          folderKey: guideEntry(
            "Key de uma pasta existente. Omita o campo para deixar o personagem na raiz.",
            { type: "string", example: '"aliados"' },
          ),
          identity: guideEntry(
            "Identidade civil, heroica, visual e narrativa do personagem.",
            { type: "object", required: true },
          ),
          attributes: guideEntry(
            "Mapa de ID oficial para valor numérico do atributo. Valores ausentes são tratados como 0.",
            {
              type: "object",
              required: true,
              example: '{ "FOR": 4, "AGI": 6 }',
            },
          ),
          skills: guideEntry(
            "Perícias treinadas ou com bônus. Cada item usa um ID oficial e valores numéricos.",
            {
              type: "array",
              required: true,
              example: '[{ "id": "ACRO", "value": 4, "others": 0 }]',
            },
          ),
          powers: guideEntry(
            "Poderes e seus efeitos, modificadores, descritores e alternativas.",
            { type: "array", required: true },
          ),
          status: guideEntry(
            "Estado e pontos da ficha. Preserve powerLevel e extraPoints; outros campos podem ser mantidos para extensões compatíveis.",
            {
              type: "object",
              required: true,
              example: '{ "powerLevel": 10, "extraPoints": 0 }',
            },
          ),
          constructProfile: guideEntry(
            "Perfil estrutural opcional de Construct. É metadata da ficha, não um asset, Device ou efeito Summon.",
            {
              type: "object",
              example:
                '{ "kind": "construct", "absentAbilities": "intellect-presence", "noStamina": true, "fortitudeImmunity": true }',
              fields: {
                kind: guideEntry("Tipo estrutural da ficha.", {
                  type: '"construct"',
                  required: true,
                  example: '"construct"',
                }),
                absentAbilities: guideEntry(
                  "Par originalmente ausente: Intellect + Presence (modo automaton) ou Strength + Agility (modo immobile-intellect).",
                  {
                    type: '"intellect-presence"|"strength-agility"',
                    required: true,
                    allowedValues: ["intellect-presence", "strength-agility"],
                  },
                ),
                restoredAbilities: guideEntry(
                  "Lista opcional de habilidades distintas recompradas do par original, sem Vigor. A graduação em attributes deve ser −4 ou maior.",
                  { type: "array", example: '["INT"]' },
                ),
                noStamina: guideEntry(
                  "Declara a ausência de Stamina exigida pelo perfil estrutural.",
                  { type: "boolean", required: true, example: "true" },
                ),
                fortitudeImmunity: guideEntry(
                  "Declara a imunidade a efeitos de Fortitude, salvo efeitos que afetem objetos.",
                  { type: "boolean", required: true, example: "true" },
                ),
              },
            },
          ),
          assets: guideEntry(
            "Bens opcionais do personagem. Use equipment para itens comuns e device para dispositivos que concedem poderes; o campo é compatível com arquivos antigos porque pode ser omitido.",
            {
              type: "array",
              example:
                '[{ "id": "equipment-1", "name": "Kit médico", "kind": "equipment", "pointCost": 3 }]',
              fields: {
                id: guideEntry(
                  "Identificador local estável do bem dentro do personagem.",
                  { type: "string", required: true, example: '"device-1"' },
                ),
                name: guideEntry(
                  "Nome exibido do equipamento ou dispositivo.",
                  {
                    type: "string",
                    required: true,
                    example: '"Exotraje de resgate"',
                  },
                ),
                kind: guideEntry(
                  "Classificação do bem. equipment é equipamento comum; device é um dispositivo com poderes vinculados.",
                  {
                    type: '"equipment"|"device"',
                    required: true,
                    example: '"device"',
                  },
                ),
                pointCost: guideEntry(
                  "Custo em pontos do bem. Deve ser inteiro e não negativo; para equipment, é abatido do orçamento de ranks de equipamento × 5.",
                  { type: "integer", required: true, example: "3" },
                ),
                descriptors: guideEntry("Descritores opcionais do bem.", {
                  type: "string[]",
                  example: '["tecnologia", "resgate"]',
                }),
                notes: guideEntry(
                  "Observações opcionais para explicar uso, limites ou contexto narrativo.",
                  { type: "string" },
                ),
                linkedPowerIds: guideEntry(
                  "IDs locais dos poderes concedidos pelo device. É obrigatório e não vazio para device; deve ser omitido para equipment.",
                  { type: "string[]", example: '["power-1"]' },
                ),
                profile: guideEntry(
                  "Perfil operacional opcional de equipment. Não use em device: os poderes vinculados são a fonte de verdade do dispositivo.",
                  {
                    type: "object",
                    example:
                      '{ "kind": "weapon", "category": "melee", "effect": { "effectId": "damage", "rank": 3, "strengthBased": true }, "criticalRange": 19 }',
                    fields: {
                      kind: guideEntry("Tipo do perfil operacional.", {
                        type: '"weapon"|"armor"|"vehicle"|"headquarters"',
                        required: true,
                        allowedValues: [
                          "weapon",
                          "armor",
                          "vehicle",
                          "headquarters",
                        ],
                      }),
                      category: guideEntry(
                        "Categoria de weapon (melee/ranged) ou armor (archaic/modern/shield). Veículos e headquarters usam size, não category.",
                        {
                          type: "string",
                          allowedValues: [
                            "melee",
                            "ranged",
                            "archaic",
                            "modern",
                            "shield",
                          ],
                        },
                      ),
                      effect: guideEntry(
                        "Efeito referencial da arma; effectId é textual e rank é inteiro não negativo. Não é um comando de combate.",
                        {
                          type: "object",
                          fields: {
                            effectId: guideEntry(
                              "ID textual do efeito, como damage ou affliction.",
                              { type: "string", required: true },
                            ),
                            rank: guideEntry("Grau do efeito da arma.", {
                              type: "integer",
                              required: true,
                            }),
                            descriptors: guideEntry(
                              "Descritores do efeito, sem duplicatas.",
                              { type: "string[]" },
                            ),
                            strengthBased: guideEntry(
                              "Indica explicitamente se o efeito soma Força; não é inferido pela categoria.",
                              { type: "boolean" },
                            ),
                          },
                        },
                      ),
                      criticalRange: guideEntry(
                        "Menor resultado de d20 que ameaça crítico; use um inteiro entre 1 e 20.",
                        { type: "integer", required: true, example: "19" },
                      ),
                      protectionRank: guideEntry(
                        "Grau de Protection para armor archaic/modern.",
                        { type: "integer" },
                      ),
                      activeDefenseBonus: guideEntry(
                        "Bônus de defesas ativas de um shield.",
                        { type: "integer" },
                      ),
                      impervious: guideEntry(
                        "Marca documental de Impervious; exige protectionRank.",
                        { type: "boolean" },
                      ),
                      limitedTo: guideEntry(
                        "Limitação textual explícita do efeito, como balístico.",
                        { type: "string" },
                      ),
                      size: guideEntry(
                        "Categoria de tamanho do veículo ou headquarters. Para veículos determina as bases de Strength, Defense e Toughness; para headquarters usa a tabela de Structure Size Categories.",
                        {
                          type: "string",
                          allowedValues: [
                            "miniscule",
                            "fine",
                            "diminutive",
                            "tiny",
                            "small",
                            "medium",
                            "large",
                            "huge",
                            "gargantuan",
                            "colossal",
                            "awesome",
                          ],
                        },
                      ),
                      strength: guideEntry(
                        "Strength explícita do veículo, nunca abaixo da base de size.",
                        { type: "integer" },
                      ),
                      speed: guideEntry(
                        "Modos de movimento do veículo; informe ao menos um e não repita mode.",
                        {
                          type: "array",
                          fields: {
                            mode: guideEntry("Ambiente ou modo de movimento.", {
                              type: "string",
                              allowedValues: [
                                "ground",
                                "water",
                                "air",
                                "space",
                                "special",
                              ],
                            }),
                            effectId: guideEntry(
                              "ID textual do efeito de movimento.",
                              { type: "string", required: true },
                            ),
                            rank: guideEntry("Grau do efeito de movimento.", {
                              type: "integer",
                              required: true,
                            }),
                          },
                        },
                      ),
                      defense: guideEntry(
                        "Defense explícita do veículo, nunca abaixo da base de size.",
                        { type: "integer" },
                      ),
                      toughness: guideEntry(
                        "Toughness explícita: para veículo, nunca abaixo da base de size; para headquarters, começa em 6 e avança em incrementos de 2.",
                        { type: "integer" },
                      ),
                      features: guideEntry(
                        "Features opcionais do veículo ou headquarters; para headquarters cada Feature representa um recurso do livro e custa 1 ponto no orçamento, enquanto este perfil apenas registra o nome. Use nomes únicos.",
                        { type: "string[]" },
                      ),
                    },
                  },
                ),
              },
            },
          ),
          defenses: guideEntry(
            "Pontos investidos nas cinco defesas ajustáveis.",
            {
              type: "object",
              example:
                '{ "aparar": 2, "esquiva": 3, "fortitude": 2, "resistencia": 2, "vontade": 3 }',
              fields: {
                aparar: guideEntry("Defesa contra ataques corpo a corpo.", {
                  type: "number",
                  example: "2",
                }),
                esquiva: guideEntry("Defesa contra ataques à distância.", {
                  type: "number",
                  example: "3",
                }),
                fortitude: guideEntry(
                  "Pontos investidos na defesa Fortitude.",
                  { type: "number", example: "2" },
                ),
                resistencia: guideEntry(
                  "Pontos investidos na defesa Resistência.",
                  { type: "number", example: "2" },
                ),
                vontade: guideEntry("Defesa contra efeitos mentais.", {
                  type: "number",
                  example: "3",
                }),
              },
            },
          ),
          customDescriptors: guideEntry(
            "Lista de descritores livres que não são efeitos de poder.",
            {
              type: "array",
              required: true,
              example: '["Exotraje", "Treinamento tático"]',
            },
          ),
        },
      },
    ),
    identity: guideEntry(
      "Objeto obrigatório dentro de cada personagem. name e heroName não podem ficar vazios.",
      {
        type: "object",
        required: true,
        fields: {
          name: guideEntry("Nome civil do personagem.", {
            type: "string",
            required: true,
            example: '"Aline Duarte"',
          }),
          heroName: guideEntry("Nome heroico ou codinome.", {
            type: "string",
            required: true,
            example: '"Sentinela"',
          }),
          alternateIdentity: guideEntry("Identidade alternativa, se houver.", {
            type: "string",
          }),
          gender: guideEntry("Gênero ou descrição de gênero.", {
            type: "string",
          }),
          age: guideEntry(
            'Idade como texto, para aceitar expressões como "desconhecida".',
            { type: "string" },
          ),
          height: guideEntry("Altura como texto.", { type: "string" }),
          weight: guideEntry("Peso como texto.", { type: "string" }),
          eyes: guideEntry("Descrição dos olhos.", { type: "string" }),
          hair: guideEntry("Descrição do cabelo.", { type: "string" }),
          groupAffiliation: guideEntry("Grupo, equipe ou organização.", {
            type: "string",
          }),
          baseOfOperations: guideEntry("Base de operações.", {
            type: "string",
          }),
          powerOrigin: guideEntry("Origem dos poderes ou capacidades.", {
            type: "string",
          }),
          motivation: guideEntry("Motivação principal.", { type: "string" }),
          placeOfBirth: guideEntry("Local de nascimento.", { type: "string" }),
          occupation: guideEntry("Profissão ou ocupação.", { type: "string" }),
          favoriteColor: guideEntry("Cor favorita.", { type: "string" }),
          profileImage: guideEntry(
            "URL opcional da imagem do personagem; somente HTTP ou HTTPS.",
            {
              type: "string",
              example: '"https://images.example.com/personagem.png"',
            },
          ),
          imagePosition: guideEntry(
            "Posição vertical do recorte da imagem, de 0 a 100.",
            { type: "number", example: "50" },
          ),
          history: guideEntry("História, origem e contexto narrativo.", {
            type: "string",
          }),
          complications: guideEntry(
            "Complicações narrativas; cada item tem name e description.",
            {
              type: "array",
              required: true,
              example:
                '[{ "name": "Identidade secreta", "description": "Protege a família." }]',
              fields: {
                name: guideEntry("Nome curto da complicação.", {
                  type: "string",
                  required: true,
                }),
                description: guideEntry("Descrição da complicação.", {
                  type: "string",
                  required: true,
                }),
              },
            },
          ),
        },
      },
    ),
    attributes: guideEntry(
      "Mapa esparso de atributos oficiais. Os IDs são FOR Força, VIG Vigor, AGI Agilidade, DES Destreza, LUT Luta, INT Intelecto, PRO Prontidão e PRE Presença.",
      {
        type: "object",
        required: true,
        allowedValues: ["FOR", "VIG", "AGI", "DES", "LUT", "INT", "PRO", "PRE"],
      },
    ),
    skills: guideEntry(
      "Lista esparsa de perícias. A aplicação completa as perícias oficiais ausentes com valor 0.",
      {
        type: "array",
        required: true,
        fields: {
          id: guideEntry(
            "ID oficial da perícia, como ACRO, ATLETISMO, INVESTIGACAO ou TECNOLOGIA.",
            { type: "string", required: true },
          ),
          value: guideEntry("Bônus/graduações da perícia.", {
            type: "number",
            required: true,
            example: "4",
          }),
          others: guideEntry("Bônus adicional ou circunstancial.", {
            type: "number",
            required: true,
            example: "0",
          }),
          parentId: guideEntry(
            "ID da perícia-modelo quando o item for uma especialização.",
            { type: "string", example: '"ESPECIALIDADE"' },
          ),
          specialization: guideEntry(
            "Nome da especialização, usado junto com parentId.",
            { type: "string", example: '"Medicina"' },
          ),
        },
      },
    ),
    powers: guideEntry(
      "Lista de poderes. Cada poder é independente e pode ter alternativas.",
      {
        type: "array",
        required: true,
        example:
          '{ "id": "power-1", "name": "Rajada ígnea", "rank": 5, "descriptors": ["fogo"], "effects": [], "modifiers": [] }',
        fields: {
          id: guideEntry(
            "ID local único do poder; use-o apenas para identificar o poder no arquivo.",
            { type: "string", required: true, example: '"power-1"' },
          ),
          name: guideEntry("Nome exibido do poder.", {
            type: "string",
            required: true,
          }),
          primaryArrangementName: guideEntry(
            "Nome opcional do arranjo principal.",
            { type: "string" },
          ),
          effects: guideEntry(
            "Efeitos que compõem o poder. Os IDs são usados por effectOptions e appliesTo.",
            { type: "array", required: true },
          ),
          rank: guideEntry("Graduação geral do poder, de 0 a 9999.", {
            type: "number",
            required: true,
            example: "5",
          }),
          descriptors: guideEntry("Descritores compartilhados do poder ou arranjo. Use effectDescriptors[ID] para descritores exclusivos de um efeito.", {
            type: "array",
            required: true,
            example: '["fogo", "energia"]',
          }),
          modifiers: guideEntry(
            "Modificadores extras ou falhas. modifierId deve ser igual a modifier.id.",
            { type: "array", required: true },
          ),
          notes: guideEntry("Observações livres sobre o poder.", {
            type: "string",
          }),
          effectOptions: guideEntry(
            "Mapa de opções por effect.id, como rank, ppCost, customName, action, range ou duration.",
            {
              type: "object",
              example: '{ "effect-1": { "rank": 5, "ppCost": 10 } }',
            },
          ),
          alternatives: guideEntry(
            "Arranjos alternativos usando a mesma estrutura de poder; omita quando não houver.",
            { type: "array" },
          ),
          image: guideEntry(
            "Imagem opcional do poder. url deve ser HTTP/HTTPS; publicId é mantido para compatibilidade do recurso.",
            { type: "object" },
          ),
        },
      },
    ),
    advantages: guideEntry(
      "Lista de vantagens da ficha; cada instância exige id, advantageId e ranks. notes e extension nomeada são opcionais.",
      {
        type: "array",
        required: true,
        example:
          '[{ "id": "advantage-1", "advantageId": "ataque_corpo_a_corpo", "ranks": 2, "notes": "Ataques corpo a corpo." }]',
      },
    ),
    effects: guideEntry(
      "Cada efeito precisa de id, name, baseCost, description, category, action, range e duration. IDs são locais ao poder.",
      {
        type: "object",
        fields: {
          id: guideEntry("ID local do efeito.", {
            type: "string",
            required: true,
            example: '"effect-1"',
          }),
          name: guideEntry("Nome do efeito.", {
            type: "string",
            required: true,
          }),
          baseCost: guideEntry("Custo base por graduação.", {
            type: "number",
            required: true,
          }),
          description: guideEntry("Descrição do efeito.", {
            type: "string",
            required: true,
          }),
          category: guideEntry("Categoria do efeito.", {
            type: "string",
            required: true,
            allowedValues: [
              "ataque",
              "controle",
              "defesa",
              "geral",
              "movimento",
              "sensorial",
            ],
          }),
          action: guideEntry("Tipo de ação.", {
            type: "string",
            required: true,
            allowedValues: [
              "padrao",
              "movimento",
              "livre",
              "reacao",
              "nenhuma",
            ],
          }),
          range: guideEntry("Alcance.", {
            type: "string",
            required: true,
            allowedValues: [
              "pessoal",
              "perto",
              "distancia",
              "percepcao",
              "graduacao",
            ],
          }),
          duration: guideEntry("Duração.", {
            type: "string",
            required: true,
            allowedValues: [
              "instantaneo",
              "concentracao",
              "sustentado",
              "continuo",
              "permanente",
            ],
          }),
        },
      },
    ),
    modifiers: guideEntry(
      "Modificador aplicado a um poder. Pode ser extra ou falha.",
      {
        type: "object",
        fields: {
          id: guideEntry("ID local da instância do modificador.", {
            type: "string",
            required: true,
          }),
          modifierId: guideEntry("Deve ser igual ao id do objeto modifier.", {
            type: "string",
            required: true,
          }),
          modifier: guideEntry(
            "Definição do modificador, com name, type, costPerRank e description.",
            { type: "object", required: true },
          ),
          customDescription: guideEntry(
            "Descrição específica desta aplicação.",
            { type: "string" },
          ),
          options: guideEntry("Opções adicionais do modificador.", {
            type: "object",
          }),
          appliesTo: guideEntry(
            "Lista opcional de effect.id aos quais o modificador se aplica.",
            { type: "array", example: '["effect-1"]' },
          ),
        },
      },
    ),
    status: guideEntry(
      "Objeto livre de status, com powerLevel e extraPoints como campos principais.",
      {
        type: "object",
        required: true,
        fields: {
          powerLevel: guideEntry("Nível de poder da ficha.", {
            type: "number",
            required: true,
            example: "10",
          }),
          extraPoints: guideEntry("Pontos extras disponíveis.", {
            type: "number",
            required: true,
            example: "0",
          }),
        },
      },
    ),
    defenses: guideEntry(
      "Defesas ajustáveis e seus pontos investidos. Omitir equivale a zero em todos os campos.",
      { type: "object" },
    ),
    customDescriptors: guideEntry(
      "Descritores narrativos gerais da ficha, fora dos poderes.",
      { type: "array", required: true },
    ),
    extensions: guideEntry(
      "Objeto reservado para campos de futuras versões ou integrações. Não use extensions para substituir campos oficiais.",
      { type: "object" },
    ),
  },
  advantageCatalog: offlineAdvantageCatalog,
  examples: {
    minimal: JSON.stringify(minimalExample, null, 2),
    foldered: JSON.stringify(folderedExample, null, 2),
    power: JSON.stringify(powerExample, null, 2),
    construct: JSON.stringify(constructExample, null, 2),
    complete: JSON.stringify(
      {
        ...powerExample,
        characters: [
          {
            ...powerExample.characters[0],
            advantages: [
              {
                id: "advantage-1",
                advantageId: "ataque_corpo_a_corpo",
                ranks: 2,
              },
            ],
          },
        ],
      },
      null,
      2,
    ),
  },
};

export function createCharacterPackTemplate(): CharacterPack {
  return {
    format: CHARACTER_PACK_FORMAT,
    version: CURRENT_CHARACTER_PACK_VERSION,
    meta: {
      template: true,
      title: "Modelo de personagem Midnight",
      description:
        "Preencha este JSON em Português com os dados de um ou mais personagens. O campo meta.aiGuide contém o contrato detalhado, os IDs oficiais e exemplos para agentes de IA. Mantenha format e version, use apenas URLs HTTP ou HTTPS para imagens e não adicione IDs internos.",
      aiGuide: CHARACTER_PACK_AI_GUIDE,
    },
    folders: [],
    characters: [
      {
        identity: {
          name: "Nome civil do personagem",
          heroName: "Codinome do personagem",
          alternateIdentity: "",
          gender: "",
          age: "",
          height: "",
          weight: "",
          eyes: "",
          hair: "",
          groupAffiliation: "",
          baseOfOperations: "",
          powerOrigin: "",
          motivation: "",
          placeOfBirth: "",
          occupation: "",
          favoriteColor: "",
          profileImage: "https://images.example.com/personagem.png",
          imagePosition: 50,
          history: "",
          complications: [],
        },
        attributes: {},
        skills: [],
        powers: [],
        advantages: [],
        status: { powerLevel: 10, extraPoints: 0 },
        defenses: {
          aparar: 0,
          esquiva: 0,
          fortitude: 0,
          resistencia: 0,
          vontade: 0,
        },
        customDescriptors: [],
      },
    ],
  };
}
