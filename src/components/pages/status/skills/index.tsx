"use client";

import React, { useState, useCallback, useMemo, useId } from "react";
import { ChevronDown, Search, X, Pencil, Settings2 } from "lucide-react";
import { EditToggle } from "@/components/ui/edit-toggle";
import { IconActionButton } from "@/components/ui/icon-action-button";
import { BlockSettingsDialog } from "@/components/ui/block-settings-dialog";
import SkillCard from "./skill-card";
import { useSkillsContext } from "@/contexts/SkillsContext";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { cn } from "@/lib/utils";
import { useSkillRollMode } from "@/hooks/use-skill-roll-mode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ComparativeCheckDialog } from "./comparative-check-dialog";
import { SkillCheckDialog } from "./skill-check-dialog";
import { TeamworkCheckDialog } from "./teamwork-check-dialog";
import type { Skill } from "./types";

type SortOption =
  | "name-asc"
  | "name-desc"
  | "attribute"
  | "value-asc"
  | "value-desc"
  | "others-asc"
  | "others-desc";

function SkillsList({
  isEditMode: initialIsEditMode = false,
}: {
  isEditMode?: boolean;
}) {
  const { skills, updateSkill, addSpecialization, removeSkill } =
    useSkillsContext();
  const { state } = useCharacterSheet();
  const { attributes } = useAttributesContext();
  const { selectedCharacter } = useCharacter();
  const { mode: skillRollMode, setMode: setSkillRollMode } = useSkillRollMode(
    selectedCharacter?.id,
  );
  const [isEditMode, setIsEditMode] = useState(initialIsEditMode);
  const [isControlsOpen, setIsControlsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [sortOption, setSortOption] = useState<SortOption>("name-asc");
  const [searchTerm, setSearchTerm] = useState("");
  const rollModeDescriptionId = useId();

  // State for new specialization
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [specName, setSpecName] = useState("");
  const [skillToCheck, setSkillToCheck] = useState<Skill | null>(null);
  const masteredSkillIds = (state?.advantages ?? [])
    .filter((advantage) => advantage.advantageId === "maestria_em_pericia")
    .flatMap((advantage) => advantage.masteredSkillIds ?? [])
    .filter((skillId): skillId is string => typeof skillId === "string");

  const templates = useMemo(
    () => INITIAL_SKILLS.filter((s) => s.isTemplate),
    [],
  );

  const handleAddSpec = () => {
    if (selectedTemplate && specName.trim()) {
      addSpecialization(selectedTemplate, specName.trim());
      setSpecName("");
      setSelectedTemplate("");
      setIsAddDialogOpen(false);
    }
  };

  const getPlaceholder = () => {
    switch (selectedTemplate) {
      case "ESPECIALIDADE":
        return "Ex: Ciência, Magia, Direito, Manha...";
      case "COMBATE_CORPO_A_CORPO":
        return "Ex: Espadas, Desarmado, Garras...";
      case "COMBATE_DISTANCIA":
        return "Ex: Armas de Fogo, Arremesso, Controle de Energia...";
      default:
        return "Ex: Ciência, Espadas, Armas de Fogo...";
    }
  };

  const handleChange = (
    id: string,
    field: "value" | "others",
    value: number,
  ) => {
    updateSkill(id, field, value);
  };

  const toggleEditMode = useCallback(() => {
    setIsEditMode((prev) => !prev);
  }, []);

  // Função para ordenar as perícias
  const sortedSkills = useMemo(() => {
    // Primeiro filtra por termo de busca e remove templates
    const filtered = skills.filter(
      (skill) =>
        !skill.isTemplate &&
        (skill.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          skill.attribute.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (skill.abbreviation &&
            skill.abbreviation
              .toLowerCase()
              .includes(searchTerm.toLowerCase()))),
    );

    // Depois ordena
    const sorted = [...filtered];

    switch (sortOption) {
      case "name-asc":
        return sorted.sort((a, b) => a.name.localeCompare(b.name));
      case "name-desc":
        return sorted.sort((a, b) => b.name.localeCompare(a.name));
      case "attribute":
        return sorted.sort((a, b) => a.attribute.localeCompare(b.attribute));
      case "value-asc":
        return sorted.sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
      case "value-desc":
        return sorted.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
      case "others-asc":
        return sorted.sort((a, b) => (a.others ?? 0) - (b.others ?? 0));
      case "others-desc":
        return sorted.sort((a, b) => (b.others ?? 0) - (a.others ?? 0));
      default:
        return sorted;
    }
  }, [skills, sortOption, searchTerm]);

  const renderEditButton = () => (
    <div className="flex items-center gap-2">
      <IconActionButton
        icon={Settings2}
        label="Configurações de Perícias"
        onClick={() => setIsSettingsOpen(true)}
      />
      <BlockSettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        title="Configurações de Perícias"
        description="Escolha como os testes de perícia devem iniciar."
      >
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Modo de teste</legend>
          <div className="rounded-lg border border-border bg-card p-3">
            <label
              htmlFor={`${rollModeDescriptionId}-direct`}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                skillRollMode === "direct" && "bg-primary/10",
              )}
            >
              <input
                id={`${rollModeDescriptionId}-direct`}
                type="radio"
                name="skills-roll-mode"
                value="direct"
                checked={skillRollMode === "direct"}
                onChange={() => setSkillRollMode("direct")}
                aria-describedby={`${rollModeDescriptionId}-direct-description`}
                className="accent-primary"
              />
              <span className="font-medium">Rolar diretamente</span>
            </label>
            <p
              id={`${rollModeDescriptionId}-direct-description`}
              className="px-3 pb-2 text-sm text-muted-foreground"
            >
              Rola imediatamente 1d20 com os modificadores atuais da perícia,
              sem escolher dificuldade, oposição ou condições antes do
              lançamento.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <label
              htmlFor={`${rollModeDescriptionId}-dialog`}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                skillRollMode === "dialog" && "bg-primary/10",
              )}
            >
              <input
                id={`${rollModeDescriptionId}-dialog`}
                type="radio"
                name="skills-roll-mode"
                value="dialog"
                checked={skillRollMode === "dialog"}
                onChange={() => setSkillRollMode("dialog")}
                aria-describedby={`${rollModeDescriptionId}-dialog-description`}
                className="accent-primary"
              />
              <span className="font-medium">Abrir modal de configuração</span>
            </label>
            <p
              id={`${rollModeDescriptionId}-dialog-description`}
              className="px-3 pb-2 text-sm text-muted-foreground"
            >
              Abre o fluxo completo para definir a dificuldade (CD), a oposição
              e as condições da tarefa antes de rolar.
            </p>
          </div>
        </fieldset>
      </BlockSettingsDialog>

      {isEditMode && (
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <IconActionButton
              icon={Pencil}
              label="Adicionar Especialização"
              className="bg-blue-600/20 text-blue-400 border-blue-500/30 hover:bg-blue-600/30"
            />
          </DialogTrigger>
          <DialogContent className="sm:max-w-106.25">
            <DialogHeader>
              <DialogTitle>Nova Especialização</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="template">Tipo de Perícia</Label>
                <select
                  id="template"
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="" disabled className="bg-background">
                    Selecione o tipo...
                  </option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id} className="bg-background">
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="spec-name">Nome da Especialização</Label>
                <Input
                  id="spec-name"
                  placeholder={getPlaceholder()}
                  value={specName}
                  onChange={(e) => setSpecName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddSpec()}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={handleAddSpec}
                disabled={!selectedTemplate || !specName.trim()}
              >
                Adicionar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <EditToggle
        isActive={isEditMode}
        onToggle={toggleEditMode}
        activeTitle="Desativar modo de edição"
        inactiveTitle="Ativar modo de edição"
      />
    </div>
  );

  const renderSortDropdown = () => (
    <div className="relative group min-w-35">
      <select
        id="skill-sort"
        name="skill-sort"
        value={sortOption}
        onChange={(e) => setSortOption(e.target.value as SortOption)}
        className="w-full h-9 pl-3 pr-8 bg-zinc-900/50 border border-white/5 text-[10px] font-black uppercase tracking-widest text-zinc-400 appearance-none focus:outline-none focus:border-blue-500/50 focus:text-blue-400 transition-all cursor-pointer hover:border-white/10"
        aria-label="Ordenar perícias"
      >
        <option value="name-asc" className="bg-zinc-950 text-zinc-400">
          Nome (A-Z)
        </option>
        <option value="name-desc" className="bg-zinc-950 text-zinc-400">
          Nome (Z-A)
        </option>
        <option value="attribute" className="bg-zinc-950 text-zinc-400">
          Por Atributo
        </option>
        <option value="value-asc" className="bg-zinc-950 text-zinc-400">
          Valor (↑)
        </option>
        <option value="value-desc" className="bg-zinc-950 text-zinc-400">
          Valor (↓)
        </option>
        <option value="others-asc" className="bg-zinc-950 text-zinc-400">
          Bônus (↑)
        </option>
        <option value="others-desc" className="bg-zinc-950 text-zinc-400">
          Bônus (↓)
        </option>
      </select>
      <ChevronDown className="absolute right-2 top-1/2 transform -translate-y-1/2 w-3 h-3 text-zinc-600 group-hover:text-zinc-400 pointer-events-none transition-colors" />
    </div>
  );

  const renderSearchInput = () => (
    <div className="relative flex-1">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-3 h-3 text-zinc-600 pointer-events-none z-10" />
      <input
        id="skill-search"
        name="skill-search"
        type="text"
        placeholder="RASTREAR PERÍCIA..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="w-full h-9 pl-8 pr-8 bg-zinc-900/50 border border-white/5 text-[10px] font-black uppercase tracking-widest text-zinc-400 placeholder:text-zinc-700 focus:outline-none focus:border-blue-500/50 focus:text-blue-400 transition-all hover:border-white/10"
        aria-label="Buscar perícias"
      />
      {searchTerm && (
        <button
          onClick={() => setSearchTerm("")}
          className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 hover:bg-zinc-800 text-zinc-600 hover:text-rose-500 rounded transition-all cursor-pointer"
          aria-label="Limpar busca"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  return (
    <div className="overflow-x-auto">
      <div className="flex items-center justify-between mb-2 gap-3">
        <h2 className="text-lg font-semibold">Perícias</h2>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <ComparativeCheckDialog />
          <button
            onClick={() => setIsControlsOpen(!isControlsOpen)}
            className={cn(
              "p-2 border transition-all duration-300",
              isControlsOpen || searchTerm
                ? "bg-blue-500/10 border-blue-500/50 text-blue-400"
                : "bg-zinc-900/50 text-zinc-500 border-white/5 hover:border-white/10",
            )}
            title="Filtrar e Buscar"
          >
            <Search className="w-4 h-4" />
          </button>
          <TeamworkCheckDialog
            key={selectedCharacter?.id}
            skills={skills}
            attributes={attributes}
            leaderName={selectedCharacter?.identity?.heroName || selectedCharacter?.identity?.name}
          />
          {renderEditButton()}
        </div>
      </div>

      {isControlsOpen && (
        <div className="flex flex-col sm:flex-row gap-2 mb-2 animate-in fade-in slide-in-from-top-2 duration-300">
          {renderSearchInput()}
          {renderSortDropdown()}
        </div>
      )}

      <table className="w-full table-fixed">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground border-b border-muted/20">
            <th className="w-[50%] sm:w-[40%] px-2 py-1 font-medium">
              Perícia
            </th>
            <th className="hidden sm:table-cell sm:w-[20%] px-2 py-1 font-medium">
              Attr
            </th>
            <th className="w-[25%] sm:w-[20%] px-1 py-1 text-center font-medium">
              Grad
            </th>
            <th className="w-[25%] sm:w-[20%] px-1 py-1 text-center font-medium">
              Outros
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-muted/10">
          {sortedSkills.map((skill) => (
            <SkillCard
              key={skill.id}
              {...skill}
              value={skill.value ?? 0}
              others={skill.others ?? 0}
              onChange={handleChange}
              onRoll={setSkillToCheck}
              rollMode={skillRollMode}
              onRemove={
                skill.parentId ? () => removeSkill(skill.id) : undefined
              }
              disabled={!isEditMode}
            />
          ))}
        </tbody>
      </table>
      <SkillCheckDialog
        open={skillToCheck !== null}
        onOpenChange={(open) => {
          if (!open) setSkillToCheck(null);
        }}
        skill={
          skillToCheck === null
            ? null
            : {
                ...sortedSkills.find(
                  (candidate) => candidate.id === skillToCheck.id,
                ),
                ...skillToCheck,
              }
        }
        attributes={attributes}
        masteredSkillIds={masteredSkillIds}
      />
      {sortedSkills.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          Nenhuma perícia encontrada
        </div>
      )}
    </div>
  );
}

export default SkillsList;
