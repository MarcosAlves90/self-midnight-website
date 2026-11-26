export {
  acceptVehicleTransfer,
  createCampaignVehicleRecord,
  createVehicleTransferOffer,
  lendCampaignVehicle,
  returnCampaignVehicle,
  setCampaignVehicleCostShares,
} from "./domain/vehicle-lifecycle";
export {
  calculateAlternateVehicleGroupEquipmentCost,
  validateVehicleCostShares,
} from "./domain/vehicle-cost-share";
export {
  parseCampaignVehicleRemoteControl,
  setCampaignVehicleRemoteControl,
} from "./domain/campaign-remote-control";
export type {
  CampaignVehicleCustody,
  CampaignVehicleRecord,
  CampaignVehicleRemoteControl,
  CreateCampaignVehicleRecordInput,
  VehicleCostShare,
  VehicleTransferOffer,
  VehicleTransferRecord,
} from "./domain/types";
