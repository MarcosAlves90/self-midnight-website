import React from "react";
import {
  Activity,
  User,
  Calendar,
  Ruler,
  Weight,
  Eye,
  Scissors,
} from "lucide-react";
import { StatField } from "./stat-field";

function BiometricDataInner() {
  React.useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.debug("[dev-biometric-data] render");
    }
  });

  return (
    <div className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border/40">
        <Activity className="w-4 h-4 text-primary" aria-hidden="true" />
        <h2 className="text-base font-semibold">Características físicas</h2>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-3">
        <StatField
          icon={<User className="w-3 h-3" aria-hidden="true" />}
          label="Gênero"
          fieldKey="gender"
          placeholder="Ex: Masculino"
          description="O gênero do personagem (Masculino, Feminino, Não-binário, etc)."
        />
        <StatField
          icon={<Calendar className="w-3 h-3" aria-hidden="true" />}
          label="Idade"
          fieldKey="age"
          placeholder="Ex: 25"
          description="A idade cronológica ou aparente do personagem."
        />
        <StatField
          icon={<Ruler className="w-3 h-3" aria-hidden="true" />}
          label="Altura"
          fieldKey="height"
          placeholder="Ex: 1.80m"
          description="A altura do personagem em metros ou pés."
        />
        <StatField
          icon={<Weight className="w-3 h-3" aria-hidden="true" />}
          label="Peso"
          fieldKey="weight"
          placeholder="Ex: 75kg"
          description="O peso do personagem em quilogramas ou libras."
        />
        <StatField
          icon={<Eye className="w-3 h-3" aria-hidden="true" />}
          label="Olhos"
          fieldKey="eyes"
          placeholder="Ex: Castanhos"
          description="A cor dos olhos do personagem."
        />
        <StatField
          icon={<Scissors className="w-3 h-3" aria-hidden="true" />}
          label="Cabelo"
          fieldKey="hair"
          placeholder="Ex: Preto"
          description="A cor e estilo do cabelo do personagem."
        />
      </div>
    </div>
  );
}

export const BiometricData = React.memo(BiometricDataInner);
