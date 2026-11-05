import { isLocalMode } from "@/lib/runtime-mode";
import type {
  CampaignCommand,
  CampaignDetail,
  CampaignRepository,
  CampaignPowerPointGrantCommand,
  CampaignVehicleCommand,
} from "./campaign-repo";
import type { Campaign } from "@/modules/campaigns";

export class LazyCampaignRepository implements CampaignRepository {
  private repositoryPromise: Promise<CampaignRepository> | null = null;

  constructor(public readonly userId: string) {}

  private getRepository(): Promise<CampaignRepository> {
    if (!this.repositoryPromise) {
      this.repositoryPromise = isLocalMode
        ? import("./local-campaign-repo").then(
            ({ LocalCampaignRepository }) =>
              new LocalCampaignRepository(this.userId),
          )
        : import("./firebase-campaign-repo").then(
            ({ FirebaseCampaignRepository }) =>
              new FirebaseCampaignRepository(this.userId),
          );
    }
    return this.repositoryPromise;
  }

  async listCampaigns(): Promise<Campaign[]> {
    return (await this.getRepository()).listCampaigns();
  }

  async getCampaign(campaignId: string): Promise<CampaignDetail> {
    return (await this.getRepository()).getCampaign(campaignId);
  }

  async previewInvitation(campaignId: string, token: string) {
    return (await this.getRepository()).previewInvitation(campaignId, token);
  }

  async createCampaign(name: string): Promise<CampaignDetail> {
    return (await this.getRepository()).createCampaign(name);
  }

  async runCampaignCommand(
    campaignId: string,
    command: CampaignCommand,
  ): Promise<{ detail?: CampaignDetail; invitationUrl?: string }> {
    return (await this.getRepository()).runCampaignCommand(campaignId, command);
  }

  async runVehicleCommand(
    campaignId: string,
    command: CampaignVehicleCommand,
  ): Promise<CampaignDetail> {
    return (await this.getRepository()).runVehicleCommand(campaignId, command);
  }

  async runPowerPointGrant(
    campaignId: string,
    command: CampaignPowerPointGrantCommand,
  ): Promise<CampaignDetail> {
    return (await this.getRepository()).runPowerPointGrant(campaignId, command);
  }
}
