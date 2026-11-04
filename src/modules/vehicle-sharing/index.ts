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
export type {
  CampaignVehicleCustody,
  CampaignVehicleRecord,
  CreateCampaignVehicleRecordInput,
  VehicleCostShare,
  VehicleTransferOffer,
  VehicleTransferRecord,
} from "./domain/types";
