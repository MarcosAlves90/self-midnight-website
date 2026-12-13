"use client";

import { Textarea } from "@/components/ui/textarea";
import { memo, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DescriptorScopeEditor } from "./descriptor-scope-editor";
import { PowerImageUpload } from "./power-image-upload";

interface HubGlobalConfigProps {
  hideCover?: boolean;
  selectedDescriptors: string[];
  onDescriptorsChange: (descriptors: string[]) => void;
  isArray: boolean;
  notes: string;
  onNotesChange: (n: string) => void;
  customDescriptors: string[];
  image?: { url: string; publicId: string };
  onImageChange: (image: { url: string; publicId: string } | undefined) => void;
  pendingImageFile?: File;
  onPendingImageChange: (file: File | undefined) => void;
}

export const HubGlobalConfig = memo(
  ({
    selectedDescriptors,
    onDescriptorsChange,
    isArray,
    notes,
    onNotesChange,
    customDescriptors,
    image,
    hideCover,
    onImageChange,
    pendingImageFile,
    onPendingImageChange,
  }: HubGlobalConfigProps) => {
    const [showAdvanced, setShowAdvanced] = useState(false);

    const notesId = useId();
    return (
      <Card className="gap-4 py-4">
        <CardHeader className="px-4">
          <CardTitle>Identidade do poder</CardTitle>
          <CardDescription>
            {hideCover ? "Acrescente descritores ou notas, se quiser." : "Acrescente uma capa, descritores ou notas, se quiser."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          {!hideCover && <PowerImageUpload
            image={image}
            onImageChange={onImageChange}
            pendingImageFile={pendingImageFile}
            onPendingImageChange={onPendingImageChange}
          />}
          <Collapsible
            open={showAdvanced}
            onOpenChange={setShowAdvanced}
            className="space-y-3"
          >
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="toolbar"
                className="group w-full justify-between whitespace-normal text-left"
              >
                Descritores e notas{" "}
                {selectedDescriptors.length > 0 && (
                  <span className="ml-auto text-muted-foreground">
                    ({selectedDescriptors.length})
                  </span>
                )}
                <ChevronDown
                  aria-hidden="true"
                  className="group-data-[state=open]:rotate-180"
                />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4">
              <DescriptorScopeEditor label={isArray ? "Descritores do arranjo" : "Descritores do poder"}
                values={selectedDescriptors} onChange={onDescriptorsChange} suggestions={customDescriptors} />
              <div className="space-y-2">
                <Label htmlFor={notesId}>Notas de execução</Label>
                <Textarea
                  id={notesId}
                  value={notes}
                  onChange={(event) => onNotesChange(event.target.value)}
                  placeholder="Anote como esse poder funciona na história."
                  className="min-h-24 text-base sm:text-sm"
                />
              </div>
            </CollapsibleContent>
          </Collapsible>
        </CardContent>
      </Card>
    );
  },
);

HubGlobalConfig.displayName = "HubGlobalConfig";
