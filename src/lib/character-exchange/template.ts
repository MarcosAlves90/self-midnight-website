import { CHARACTER_PACK_FORMAT, CURRENT_CHARACTER_PACK_VERSION } from "./constants";
import type { CharacterPack } from "./types";

export function createCharacterPackTemplate(): CharacterPack {
  return {
    format: CHARACTER_PACK_FORMAT,
    version: CURRENT_CHARACTER_PACK_VERSION,
    meta: {
      template: true,
      title: "Modelo de personagem Midnight",
      description: "Preencha os campos em Português com os dados do personagem. Mantenha format e version, use apenas URLs HTTP ou HTTPS para imagens e não adicione IDs internos.",
    },
    folders: [],
    characters: [{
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
      status: { powerLevel: 10, extraPoints: 0 },
      defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
      customDescriptors: [],
    }],
  };
}
