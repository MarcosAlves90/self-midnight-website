import type { InventionResponse } from "@/components/pages/encounter/encounter-invention-client";
import type { InventionCommand } from "@/modules/encounter-session-state/application/invention-command";
const query = new URLSearchParams(location.search);
if (query.get("workshop") === "1") {
  if (location.hostname !== "127.0.0.1") throw Error("Local fixture only.");
  const receipt = { projectId: "synthetic-project", mode: "normal" as const, points: 8, undiscountedPoints: 10,
    assetId: "synthetic-asset", powerId: "synthetic-power" };
  let response: InventionResponse = query.get("workshopEmpty") === "1" ? { invention: null } : {
    invention: {
      stage: "active", thisScene: true, canAcceptRenew: false, canAcceptRush: false,
      purchaseOffer: receipt, sheetVersion: 1,
      project: { id: receipt.projectId, method: "inventor", phase: "spent", step: "execute",
        recipe: { id: "fictional-device", label: "Protótipo de treino", auditedPowerPointCost: 10 },
        work: { unit: "seconds", amount: 144_000 }, usedInScene: "synthetic-606" },
    },
  };
  const commands: InventionCommand[] = [];
  Object.assign(window, { inventionWorkshopFixture: { commands } });
  const fetchOther = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    if (url.pathname !== "/api/encounters/synthetic-606/inventions") return fetchOther(input, init);
    if (init?.method === "POST") {
      const command = JSON.parse(String(init.body)) as InventionCommand;
      commands.push(command);
      if (command.action === "purchase-permanent" && response.invention?.purchaseOffer) {
        if (command.expectedPoints !== receipt.points || command.expectedMode !== receipt.mode || command.expectedSheetVersion !== 1 ||
            command.actorId !== "actor" || command.expectedVersion !== 4)
          return Response.json({ message: "Orçamento fictício inválido" }, { status: 409 });
        response = { invention: { ...response.invention, thisScene: false, purchaseOffer: undefined, purchased: receipt } };
      } else if (command.action === "submit-recipe" && response.invention === null) {
        response = { invention: { stage: "recipe-draft", thisScene: false, canAcceptRenew: false,
          canAcceptRush: false, project: { id: "fixture-draft", method: command.method, phase: "working",
            recipe: { id: "draft", label: command.candidate.name, auditedPowerPointCost: command.candidate.rank },
            step: "design", work: { unit: "seconds", amount: 3600 } } } };
      } else return Response.json({ message: "Comando inesperado no fixture" }, { status: 409 });
    }
    return Response.json(response);
  };
}
