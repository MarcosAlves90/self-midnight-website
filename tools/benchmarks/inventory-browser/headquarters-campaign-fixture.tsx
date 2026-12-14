import { CampaignHeadquartersPanel } from "@/components/pages/campaign/campaign-headquarters-panel";
import type { Campaign } from "@/modules/campaigns";
import type { CampaignHeadquarters, HeadquartersCommand } from "@/modules/campaigns/domain/headquarters";
import type { CharacterDocument } from "@/lib/types/character";
import type { EquipmentHeadquartersProfile } from "@/modules/character-assets";

const date = new Date("2026-01-01T00:00:00Z");
const owner = "synthetic-owner";
const campaign: Campaign = {
  id: "hq-browser-fixture", name: "Campanha fictícia", ownerUserId: owner,
  members: [{ userId: owner, role: "administrator", joinedAt: date, characterIds: ["ficha-iris"] },
    { userId: "synthetic-player", role: "member", joinedAt: date, characterIds: ["ficha-eco"] }],
  invitations: [], vehicleAssetIds: [], version: 1, createdAt: date, updatedAt: date,
};
const profile: EquipmentHeadquartersProfile = {
  kind: "headquarters", size: "medium", toughness: 10, construction: { version: 1, facilities: [
    { id: "communications" }, { id: "computer" }, { id: "library" }, { id: "living-space" },
  ] },
};
const owned: CharacterDocument = {
  id: "ficha-iris", userId: owner, version: 1, createdAt: date, updatedAt: date,
  identity: { name: "Íris", heroName: "Íris" } as CharacterDocument["identity"],
  attributes: [], powers: [], skills: [], advantages: [], customDescriptors: [],
  status: { powerLevel: 10, extraPoints: 0 },
  assets: [{ id: "fixture-base", name: "Sede Iris fictícia", kind: "equipment", pointCost: 7, profile }],
};
let base: CampaignHeadquarters = {
  id: "f".repeat(64), name: "Sede Iris fictícia", assetId: "fixture-base", characterId: owned.id, ownerId: owner,
  ownerJoinedAt: date.toISOString(), size: "medium", toughness: 10, descriptions: ["Comunicações", "Biblioteca"],
  constructionPrice: 7, fundingRevision: 0, contributions: [], generation: 1,
  active: true, access: [], communicationsFeature: "communications",
};
const enable = new URLSearchParams(location.search).get("headquartersCampaign") === "1";
export const headquartersFixture = { commands: [] as HeadquartersCommand[] };
if (enable) {
  if (location.hostname !== "127.0.0.1") throw Error("Local fixture only.");
  Object.assign(window, { headquartersFixture });
  const fetchOther = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    if (url.pathname !== "/api/campaigns/hq-browser-fixture/headquarters") return fetchOther(input, init);
    if (init?.method === "POST") {
      const command = JSON.parse(String(init.body)) as HeadquartersCommand;
      headquartersFixture.commands.push(command);
      if (command.type === "share" && command.expectedRevision === base.fundingRevision) {
        base = { ...base, contributions: command.contributions, fundingRevision: command.expectedRevision + 1 };
      } else return Response.json({ message: "Desatualizado" }, { status: 409 });
    }
    return Response.json({ bases: [base], transmissions: [] });
  };
}

export function HeadquartersCampaignFixture() {
  return <CampaignHeadquartersPanel campaign={campaign} actorId={owner} isAdministrator
    characters={[owned]} memberLabel={(id) => id === owner ? "Íris" : "Eco"} />;
}
