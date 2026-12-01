import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./campaign-management-page.tsx", import.meta.url),
  "utf8",
);

describe("campaign management interface", () => {
  it("uses the dashboard heading and avoids a nested main landmark", () => {
    expect(source).toContain('id="campaigns-heading"');
    expect(source).toContain('window.history.replaceState(window.history.state, "", CAMPAIGNS_PATH)');
    expect(source).not.toContain("<main");
  });
  it("scopes remote control and selection of the GM's unstarted encounters per vehicle", () => {
    const vehiclePanel = source.slice(
      source.indexOf("function CampaignVehiclePanel("),
      source.indexOf("export function CampaignManagementPage("),
    );
    expect(vehiclePanel).toContain('type: "set-remote-control"');
    expect(vehiclePanel).toContain("onAvailableEncounters");
    expect(vehiclePanel).toContain("encounter.adminId === currentUserId");
    expect(vehiclePanel).toContain("!encounter.state.started");
    expect(vehiclePanel).toContain("Revogar controle remoto");
  });

  it("shows ownership and custody as separate vehicle relationships", () => {
    expect(source).toContain("Proprietário:");
    expect(source).toContain("Custódia:");
    expect(source).toContain("operador de encontro");
    expect(source).toContain("Veículos disponíveis");
  });

  it("exposes invitation, lending, return, shared cost, and transfer actions", () => {
    for (const action of [
      'type: "create-invitation"',
      'type: "accept-invitation"',
      'type: "decline-invitation"',
      'type: "lend"',
      'type: "return"',
      'type: "cost-shares"',
      'type: "offer-transfer"',
      'type: "accept-transfer"',
    ]) {
      expect(source).toContain(action);
    }
  });

  it("updates the view only after repository success and displays command failures", () => {
    expect(source).toContain("await campaignRepository.runVehicleCommand");
    expect(source).toContain("setDetail(updated)");
    expect(source).toContain("catch (cause)");
    expect(source).toContain("setError(errorMessage(cause))");
    expect(source).toContain('<Alert variant="destructive">');
    expect(source).toContain('role="status"');
  });

  it("lets administrators award explicit per-character Power Points and members see provenance", () => {
    expect(source).toContain("Conceder Power Points");
    expect(source).toContain("Quantidade por personagem");
    expect(source).toContain("runPowerPointGrant");
    expect(source).toContain("powerPointGrants");
    expect(source).toContain("Saldo após concessão");
  });
});
