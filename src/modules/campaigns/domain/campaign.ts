import type { Campaign, CampaignInvitation, CampaignMember } from "./types";

function requiredText(value: string, field: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${field} é obrigatório.`);
  return normalized;
}

function administrator(campaign: Campaign, actorUserId: string): boolean {
  return campaign.members.some(
    (member) =>
      member.userId === actorUserId && member.role === "administrator",
  );
}

function invitationForToken(
  campaign: Campaign,
  tokenHash: string,
): CampaignInvitation {
  const invitation = campaign.invitations.find(
    (candidate) => candidate.tokenHash === tokenHash,
  );
  if (!invitation) throw new Error("Convite não encontrado ou inválido.");
  if (invitation.revokedAt) throw new Error("Este convite foi revogado.");
  if (invitation.acceptedAt || invitation.declinedAt) {
    throw new Error("Este convite já foi usado ou respondido.");
  }
  return invitation;
}

export function createCampaign(input: {
  id: string;
  name: string;
  ownerUserId: string;
  now?: Date;
}): Campaign {
  const now = input.now ?? new Date();
  const id = requiredText(input.id, "O identificador da campanha");
  const ownerUserId = requiredText(input.ownerUserId, "O administrador");
  const member: CampaignMember = {
    userId: ownerUserId,
    role: "administrator",
    characterIds: [],
    joinedAt: now,
  };

  return {
    id,
    name: requiredText(input.name, "O nome da campanha"),
    ownerUserId,
    members: [member],
    invitations: [],
    vehicleAssetIds: [],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function createCampaignInvitation(
  campaign: Campaign,
  invitation: Pick<
    CampaignInvitation,
    "id" | "createdBy" | "tokenHash" | "expiresAt"
  >,
  actorUserId: string,
  now = new Date(),
): Campaign {
  if (!administrator(campaign, actorUserId)) {
    throw new Error("Somente um administrador pode criar convites.");
  }
  const id = requiredText(invitation.id, "O identificador do convite");
  const tokenHash = requiredText(invitation.tokenHash, "O token do convite");
  if (invitation.createdBy !== actorUserId) {
    throw new Error(
      "O criador do convite não corresponde ao usuário autenticado.",
    );
  }
  if (campaign.invitations.some((existing) => existing.id === id)) {
    throw new Error("Já existe um convite com esse identificador.");
  }
  if (
    campaign.invitations.some((existing) => existing.tokenHash === tokenHash)
  ) {
    throw new Error("O token do convite já está em uso.");
  }
  if (!(invitation.expiresAt instanceof Date) || invitation.expiresAt <= now) {
    throw new Error("A validade do convite deve estar no futuro.");
  }

  return {
    ...campaign,
    invitations: [
      ...campaign.invitations,
      {
        ...invitation,
        id,
        tokenHash,
        createdAt: now,
      },
    ],
    version: campaign.version + 1,
    updatedAt: now,
  };
}

export function acceptCampaignInvitation(
  campaign: Campaign,
  tokenHash: string,
  userId: string,
  now = new Date(),
): Campaign {
  const normalizedUserId = requiredText(userId, "O usuário");
  if (campaign.members.some((member) => member.userId === normalizedUserId)) {
    throw new Error("Este usuário já é membro da campanha.");
  }
  const invitation = invitationForToken(campaign, tokenHash);
  if (invitation.expiresAt <= now) throw new Error("O convite expirou.");

  return {
    ...campaign,
    members: [
      ...campaign.members,
      {
        userId: normalizedUserId,
        role: "member",
        characterIds: [],
        joinedAt: now,
      },
    ],
    invitations: campaign.invitations.map((candidate) =>
      candidate.id === invitation.id
        ? { ...candidate, acceptedBy: normalizedUserId, acceptedAt: now }
        : candidate,
    ),
    version: campaign.version + 1,
    updatedAt: now,
  };
}

export function declineCampaignInvitation(
  campaign: Campaign,
  tokenHash: string,
  userId: string,
  now = new Date(),
): Campaign {
  const normalizedUserId = requiredText(userId, "O usuário");
  const invitation = invitationForToken(campaign, tokenHash);
  if (invitation.expiresAt <= now) throw new Error("O convite expirou.");
  return {
    ...campaign,
    invitations: campaign.invitations.map((candidate) =>
      candidate.id === invitation.id
        ? { ...candidate, declinedBy: normalizedUserId, declinedAt: now }
        : candidate,
    ),
    version: campaign.version + 1,
    updatedAt: now,
  };
}

export function revokeCampaignInvitation(
  campaign: Campaign,
  invitationId: string,
  actorUserId: string,
  now = new Date(),
): Campaign {
  if (!administrator(campaign, actorUserId)) {
    throw new Error("Somente um administrador pode revogar convites.");
  }
  const invitation = campaign.invitations.find(
    (candidate) => candidate.id === invitationId,
  );
  if (!invitation || invitation.acceptedAt || invitation.declinedAt) {
    throw new Error("O convite não está mais disponível para revogação.");
  }
  return {
    ...campaign,
    invitations: campaign.invitations.map((candidate) =>
      candidate.id === invitationId
        ? { ...candidate, revokedAt: now }
        : candidate,
    ),
    version: campaign.version + 1,
    updatedAt: now,
  };
}

export function registerCampaignCharacter(
  campaign: Campaign,
  userId: string,
  characterId: string,
  ownedCharacterIds: readonly string[],
  now = new Date(),
): Campaign {
  const member = campaign.members.find(
    (candidate) => candidate.userId === userId,
  );
  if (!member) throw new Error("Somente membros podem vincular personagens.");
  if (!ownedCharacterIds.includes(characterId)) {
    throw new Error("O personagem precisa pertencer ao próprio membro.");
  }
  if (member.characterIds.includes(characterId)) return campaign;
  return {
    ...campaign,
    members: campaign.members.map((candidate) =>
      candidate.userId === userId
        ? {
            ...candidate,
            characterIds: [...candidate.characterIds, characterId],
          }
        : candidate,
    ),
    version: campaign.version + 1,
    updatedAt: now,
  };
}

export function removeCampaignMember(
  campaign: Campaign,
  userId: string,
  actorUserId: string,
  now = new Date(),
): Campaign {
  if (!administrator(campaign, actorUserId)) {
    throw new Error("Somente um administrador pode remover membros.");
  }
  if (userId === campaign.ownerUserId) {
    throw new Error(
      "O administrador responsável não pode sair sem transferir a campanha.",
    );
  }
  if (!campaign.members.some((member) => member.userId === userId)) {
    throw new Error("O membro não pertence à campanha.");
  }
  return {
    ...campaign,
    members: campaign.members.filter((member) => member.userId !== userId),
    version: campaign.version + 1,
    updatedAt: now,
  };
}

export function leaveCampaign(
  campaign: Campaign,
  userId: string,
  now = new Date(),
): Campaign {
  if (userId === campaign.ownerUserId) {
    throw new Error(
      "O administrador responsável deve transferir a campanha antes de sair.",
    );
  }
  if (!campaign.members.some((member) => member.userId === userId)) {
    throw new Error("O usuário não pertence à campanha.");
  }
  return {
    ...campaign,
    members: campaign.members.filter((member) => member.userId !== userId),
    version: campaign.version + 1,
    updatedAt: now,
  };
}
