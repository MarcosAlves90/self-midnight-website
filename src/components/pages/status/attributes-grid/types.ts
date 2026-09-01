import type { Attribute } from "@/lib/types/character";

export type { Attribute } from "@/lib/types/character";

export interface AttributesGridProps {
  initialAttributes?: Attribute[];
  onAttributesChange?: (attributes: Attribute[]) => void;
  disabled?: boolean;
  editable?: boolean;
}
