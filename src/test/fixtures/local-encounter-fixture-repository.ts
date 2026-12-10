import type { CreateEncounterInput, EncounterDocument } from "@/services/repository/encounter-repo";
import { LocalEncounterRepository } from "@/services/repository/local-encounter-repo";

// Exercise persisted historical records without admitting new legacy writes through the app.
export class LocalEncounterFixtureRepository extends LocalEncounterRepository {
  override createEncounter(input: CreateEncounterInput): Promise<EncounterDocument> {
    return input.tabletop === true ? super.createEncounter(input) : this.createEncounterRecord(input);
  }
}
