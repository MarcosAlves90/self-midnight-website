export class CharacterPackVersionError extends Error {
  constructor(version: unknown) {
    super(
      `A versão ${String(version)} do pacote de personagens não é suportada.`,
    );
    this.name = "CharacterPackVersionError";
  }
}
