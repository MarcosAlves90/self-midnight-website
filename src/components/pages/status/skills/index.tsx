"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NativeSelect } from "@/components/ui/native-select";
import { STATUS_FIELD, StatusHeader } from "@/components/ui/status-controls";
import React, { useRef, useState, useCallback, useMemo, useId } from "react";
import { ChevronDown, Search, X, Pencil, Settings2 } from "lucide-react";
import { EditToggle } from "@/components/ui/edit-toggle";
import { IconActionButton } from "@/components/ui/icon-action-button";
import { BlockSettingsDialog } from "@/components/ui/block-settings-dialog";
import SkillCard from "./skill-card";
import { getSkillColumnTotals } from "./skill-column-totals";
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
  heading = "Perícias",
}: {
  isEditMode?: boolean;
  heading?: string;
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
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [sortOption, setSortOption] = useState<SortOption>("name-asc");
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("pt-BR");
  const clearSearch = () => {
    setSearchTerm("");
    (searchInputRef.current ?? searchToggleRef.current)?.focus();
  };
  const rollModeDescriptionId = useId();
  const controlsId = useId();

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
        (skill.name.toLowerCase().includes(normalizedSearch) ||
          skill.attribute.toLowerCase().includes(normalizedSearch) ||
          (skill.abbreviation &&
            skill.abbreviation.toLowerCase().includes(normalizedSearch))),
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
  }, [skills, sortOption, normalizedSearch]);

  const skillTotals = useMemo(() => getSkillColumnTotals(skills), [skills]);
  const totalSkills = skillTotals.count;

  const renderEditButton = () => (
    <>
      <IconActionButton
        ref={settingsTriggerRef}
        icon={Settings2}
        label="Configurações de Perícias"
        onClick={() => setIsSettingsOpen(true)}
      />
      <BlockSettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        title="Configurações de Perícias"
        triggerRef={settingsTriggerRef}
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
            <IconActionButton icon={Pencil} label="Adicionar Especialização" />
          </DialogTrigger>
          <DialogContent className="sm:max-w-106.25">
            <DialogHeader>
              <DialogTitle>Nova Especialização</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="template">Tipo de Perícia</Label>
                <NativeSelect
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
                </NativeSelect>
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
        label="Editar perícias"
        activeTitle="Desativar modo de edição"
        inactiveTitle="Ativar modo de edição"
      />
    </>
  );

  const renderSortDropdown = () => (
    <div className="relative min-w-0 flex-1 basis-36">
      <NativeSelect
        id="skill-sort"
        name="skill-sort"
        value={sortOption}
        onChange={(e) => setSortOption(e.target.value as SortOption)}
        className={cn(STATUS_FIELD, "appearance-none pr-8")}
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
      </NativeSelect>
      <ChevronDown className="absolute right-2 top-1/2 transform -translate-y-1/2 w-3 h-3 text-zinc-600 group-hover:text-zinc-400 pointer-events-none transition-colors" />
    </div>
  );

  const renderSearchInput = () => (
    <div className="relative min-w-0 flex-1 basis-40">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-3 h-3 text-zinc-600 pointer-events-none z-10" />
      <Input
        ref={searchInputRef}
        id="skill-search"
        name="skill-search"
        type="text"
        placeholder="Buscar perícias…"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className={cn(STATUS_FIELD, "pl-8 pr-11")}
        aria-label="Buscar perícias"
      />
      {searchTerm && (
        <button
          type="button"
          onClick={clearSearch}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          aria-label="Limpar busca"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  return (
    <div className="min-w-0">
      <StatusHeader
        className="mb-3"
        title={heading}
        actions={
          <>
            <ComparativeCheckDialog />
            <TeamworkCheckDialog
              key={selectedCharacter?.id}
              skills={skills}
              attributes={attributes}
              leaderName={
                selectedCharacter?.identity?.heroName ||
                selectedCharacter?.identity?.name
              }
            />
            <IconActionButton
              ref={searchToggleRef}
              icon={Search}
              label="Buscar e ordenar perícias"
              aria-expanded={isControlsOpen}
              aria-controls={isControlsOpen ? controlsId : undefined}
              className={cn(
                (isControlsOpen || normalizedSearch) &&
                  "border-primary/60 bg-primary/10 text-primary",
              )}
              onClick={() => setIsControlsOpen((open) => !open)}
            />
            {renderEditButton()}
          </>
        }
      />

      {isControlsOpen && (
        <div id={controlsId} className="mb-3 flex min-w-0 flex-wrap gap-2">
          {renderSearchInput()}
          {renderSortDropdown()}
        </div>
      )}

      {normalizedSearch && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background/40 px-3 py-1">
          <p
            role="status"
            className="min-w-0 wrap-anywhere text-sm text-muted-foreground"
          >
            {sortedSkills.length} de {totalSkills} perícias · “
            {searchTerm.trim()}”
          </p>
          <Button
            type="button"
            variant="ghost"
            size="toolbar"
            onClick={clearSearch}
          >
            Limpar filtro
          </Button>
        </div>
      )}

      <Table className="w-full table-fixed">
        <TableHeader>
          <TableRow className="text-left text-xs text-muted-foreground border-b border-muted/20">
            <TableHead className="w-[43%] sm:w-[35%] px-2 py-1 font-medium">
              Perícia
            </TableHead>
            <TableHead className="hidden sm:table-cell sm:w-[20%] px-2 py-1 font-medium">
              Atributo
            </TableHead>
            <TableHead className="w-[19%] sm:w-[15%] px-1 py-1 text-center font-medium">
              Graus
            </TableHead>
            <TableHead className="w-[19%] sm:w-[15%] px-1 py-1 text-center font-medium">
              Outros
            </TableHead>
            <TableHead scope="col" className="w-[19%] px-1 py-1 text-center font-medium sm:w-[15%]">
              Total
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody className="divide-y divide-muted/10">
          {sortedSkills.map((skill) => (
            <SkillCard
              key={JSON.stringify([selectedCharacter?.id, skill.id])}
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
          {sortedSkills.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={5}
                className="py-3 text-center text-sm text-muted-foreground"
              >
                Nenhuma perícia encontrada
              </TableCell>
            </TableRow>
          )}
        </TableBody>
        <TableFooter
          aria-label="Totais de perícias da ficha inteira"
          className="bg-transparent"
        >
          <TableRow className="bg-muted/50">
            <th scope="row" className="px-2 py-2 text-left text-xs">
              Total da ficha
            </th>
            <TableCell className="hidden sm:table-cell" />
            <TableCell
              aria-label={`Total de Graus: ${skillTotals.ranks ?? "Indisponível"}`}
              className="whitespace-normal wrap-anywhere px-1 py-2 text-center tabular-nums"
            >
              {skillTotals.ranks ?? "—"}
            </TableCell>
            <TableCell
              aria-label={`Total de Outros: ${skillTotals.others ?? "Indisponível"}`}
              className="whitespace-normal wrap-anywhere px-1 py-2 text-center tabular-nums"
            >
              {skillTotals.others ?? "—"}
            </TableCell>
            <TableCell />
          </TableRow>
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={5} className="whitespace-normal p-0 text-right text-xs">
              <div className="rounded-b-md bg-muted/50 px-2 py-2">
                Graus + Outros:{" "}
                <strong className="tabular-nums">
                  {skillTotals.combined ?? "Indisponível"}
                </strong>
              </div>
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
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
        advantages={state?.advantages}
        powers={state?.powers}
      />
    </div>
  );
}

export default SkillsList;
