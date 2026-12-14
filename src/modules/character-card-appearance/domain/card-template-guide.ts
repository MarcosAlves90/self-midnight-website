import { CARD_TEMPLATE_LIMITS, type CardTemplateV1 } from "./card-template";
import { PILOT_FRAME_IDS } from "./card-presentation";

export const CARD_TEMPLATE_GUIDE_EXAMPLE = {
  version: 1,
  name: "Corsário de exemplo",
  frame: "corsair",
  accent: { mode: "custom", value: "#9B7549" },
  layout: "title-bottom",
  portrait: { fit: "contain" },
  ornaments: [{
    type: "motif", motif: "compass", color: "#DFBC78", x: 43, y: 5, width: 14, height: 90, opacity: 0.8,
  }],
} satisfies CardTemplateV1;

/** Static authoring input. Do not interpolate any sheet or account details. */
export const CARD_TEMPLATE_AUTHORING_GUIDE = `Gere um único objeto JSON MidNight Card Format v1 para uma aparência fictícia, sem Markdown nem explicações.
Use apenas as propriedades do exemplo. Molduras disponíveis nesta prévia: ${PILOT_FRAME_IDS.join(", ")}. Outros IDs podem existir no formato, mas ainda não podem ser visualizados.
Selecione layout classic, title-top ou title-bottom e portrait.fit cover ou contain. accent é { "mode": "favorite" }, { "mode": "preset" } ou { "mode": "custom", "value": "#RRGGBB" }.
Use nome de modelo com até ${CARD_TEMPLATE_LIMITS.name} caracteres e nada que identifique uma ficha ou pessoa. Não inclua nomes de jogadores, IDs, retrato, nível de poder, estado de ocultação, endereços, HTML, CSS, scripts ou anexos.
ornaments pode ser []. Cada ornamento usa x, y, width e height em porcentagens dentro da faixa decorativa (0–100, tamanho positivo, sem ultrapassar a faixa), e opacity de 0 a 1. Tipos: shape (shape line/rect/circle/diamond e color); motif (motif rosette/compass/knot/circuit e color); gradient (direction top/right/bottom/left e cores from/to). Cores de 6 dígitos hex. Máximo de ${CARD_TEMPLATE_LIMITS.ornaments} ornamentos, incluindo no máximo ${CARD_TEMPLATE_LIMITS.gradients} gradientes, e ${CARD_TEMPLATE_LIMITS.bytes / 1024} KiB UTF-8 no arquivo.
Exemplo de forma e valores:
${JSON.stringify(CARD_TEMPLATE_GUIDE_EXAMPLE, null, 2)}`;
