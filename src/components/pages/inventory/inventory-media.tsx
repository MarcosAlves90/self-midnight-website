"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { requestAccountMedia } from "@/lib/account-media-client";
import { isLocalMode } from "@/lib/runtime-mode";
import { cn } from "@/lib/utils";
import {
  externalInventoryImageUrl,
  isInventoryOwnedMediaId,
  normalizeInventoryHttpsUrl,
  ownedInventoryImageUrl,
} from "@/lib/inventory-media-reference";
import type { InventoryImage as InventoryImageData } from "./inventory-edit";

export type InventoryView = "table" | "cards";
const preference = "midnight.inventory.view";
const viewChanged = "midnight-inventory-view-changed";
let transientView: InventoryView | undefined;

export function readInventoryView(): InventoryView {
  if (transientView) return transientView;
  try {
    return localStorage.getItem(preference) === "cards" ? "cards" : "table";
  } catch {
    return "table";
  }
}

export function subscribeInventoryView(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === preference || event.key === null) {
      transientView = undefined;
      notify();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(viewChanged, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(viewChanged, notify);
  };
}

export function setInventoryView(view: InventoryView) {
  try {
    localStorage.setItem(preference, view);
    transientView = undefined;
  } catch {
    transientView = view;
  }
  window.dispatchEvent(new Event(viewChanged));
}

type ImageMode = "keep" | "remove" | "link" | "upload";
export type ImageDraft = { mode: ImageMode; link: string; file?: File };
export const emptyImageDraft = (): ImageDraft => ({ mode: "keep", link: "" });

const mimeTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const imageSizeLimit = 5 * 1024 * 1024;
const localSizeLimit = 512 * 1024;

export const inventoryImageLink = externalInventoryImageUrl;
export const inventoryUploadOwnerOnly =
  "Somente o dono da ficha pode enviar um arquivo. Você pode manter a imagem atual ou colar um link HTTPS.";

function fileValidation(file?: File): string | undefined {
  if (!file) return "Selecione uma imagem.";
  if (!mimeTypes.includes(file.type))
    return "Use uma imagem JPEG, PNG, WebP ou GIF.";
  if (file.size === 0) return "O arquivo está vazio.";
  if (file.size > (isLocalMode ? localSizeLimit : imageSizeLimit)) {
    return isLocalMode
      ? "No modo local, escolha uma imagem de até 512 KB."
      : "Escolha uma imagem de até 5 MB.";
  }
}

function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Imagem inválida."));
    reader.readAsDataURL(file);
  });
}

export function cleanupInventoryMedia(
  publicId: string,
  commitMayStillBePending = false,
): void {
  if (
    !isLocalMode &&
    !commitMayStillBePending &&
    isInventoryOwnedMediaId(publicId)
  ) {
    void requestAccountMedia("DELETE", {
      public_id: publicId,
      inventoryOnly: true,
    }).catch(() => undefined);
  }
}

export async function resolveInventoryImage(
  draft: ImageDraft,
  current: InventoryImageData = {},
  options: { canUpload?: boolean; expectedUploaderUid?: string } = {},
): Promise<{ image: InventoryImageData; uploadedMediaId?: string }> {
  switch (draft.mode) {
    case "keep":
      return { image: current };
    case "remove":
      return { image: {} };
    case "link": {
      const url = inventoryImageLink(draft.link);
      if (!url) throw new Error("Informe um link HTTPS direto para a imagem.");
      return { image: { imageUrl: url } };
    }
    case "upload": {
      if (options.canUpload === false)
        throw new Error(inventoryUploadOwnerOnly);
      const error = fileValidation(draft.file);
      if (error || !draft.file)
        throw new Error(error ?? "Selecione uma imagem.");
      const image = await readImageFile(draft.file);
      if (isLocalMode) {
        const preview = new Image();
        preview.src = image;
        await preview.decode().catch(() => {
          throw new Error("O arquivo não é uma imagem válida.");
        });
        return { image: { imageUrl: image } };
      }
      const response = await requestAccountMedia(
        "POST",
        {
          image,
          folder: "midnight-blue/inventory",
        },
        options.expectedUploaderUid,
      ).catch(() => undefined);
      const result: {
        ok?: boolean;
        result?: { secure_url?: string; public_id?: string };
      } | null = (await response?.json().catch(() => null)) ?? null;
      const publicId = result?.result?.public_id;
      const url =
        typeof publicId === "string"
          ? ownedInventoryImageUrl(result?.result?.secure_url, publicId)
          : undefined;
      if (
        !response?.ok ||
        !result?.ok ||
        !url ||
        typeof publicId !== "string"
      ) {
        if (result?.ok && typeof publicId === "string")
          cleanupInventoryMedia(publicId);
        throw new Error(
          "Não foi possível enviar a imagem. Seus dados continuam no formulário.",
        );
      }
      return {
        image: { managedUploadId: publicId },
        uploadedMediaId: publicId,
      };
    }
  }
}

function ImageOrIcon({
  source,
  children,
}: {
  source: string;
  children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return children;
  // External thumbnails are browser-fetched (no Next server image proxy).
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={source}
      alt=""
      className="size-full object-cover"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function InventoryImage({
  url,
  className,
  preview = false,
  managed = false,
  children,
}: {
  url?: string;
  className?: string;
  preview?: boolean;
  managed?: boolean;
  children?: ReactNode;
}) {
  const source =
    typeof url === "string" &&
    ((managed ? normalizeInventoryHttpsUrl(url) : inventoryImageLink(url)) ??
      ((isLocalMode &&
        /^data:image\/(?:jpeg|png|gif|webp);base64,/.test(url)) ||
      (preview && url.startsWith("blob:"))
        ? url
        : undefined));
  const fallback = children ?? <ImageOff className="size-5" />;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-md border bg-muted text-muted-foreground",
        className,
      )}
    >
      {source ? (
        <ImageOrIcon key={source} source={source}>
          {fallback}
        </ImageOrIcon>
      ) : (
        fallback
      )}
    </div>
  );
}

export function InventoryImageFields({
  draft,
  currentUrl,
  currentManaged,
  canUpload = true,
  error,
  onChange,
}: {
  draft: ImageDraft;
  currentUrl?: string;
  currentManaged?: boolean;
  canUpload?: boolean;
  error?: string;
  onChange: (next: ImageDraft) => void;
}) {
  const [objectUrl, setObjectUrl] = useState<{ file: File; url: string }>();
  const file = draft.file;
  useEffect(
    () => () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl.url);
    },
    [objectUrl],
  );

  const preview =
    draft.mode === "link"
      ? inventoryImageLink(draft.link)
      : draft.mode === "upload"
        ? file && objectUrl?.file === file
          ? objectUrl.url
          : undefined
        : draft.mode === "keep"
          ? currentUrl
          : undefined;
  const anyError =
    error ||
    (draft.mode === "upload" && file ? fileValidation(file) : undefined);
  return (
    <div className="space-y-2">
      <Label htmlFor="asset-image-mode">
        Imagem <span className="text-muted-foreground">(opcional)</span>
      </Label>
      <div className="flex items-start gap-3">
        {preview && (
          <InventoryImage
            url={preview}
            managed={draft.mode === "keep" && currentManaged}
            preview
            className="size-16"
          />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <NativeSelect
            id="asset-image-mode"
            className="w-full"
            value={draft.mode}
            aria-describedby={canUpload ? undefined : "asset-image-upload-help"}
            onChange={(event) => {
              const mode = event.target.value as ImageMode;
              if (mode === "upload" && !canUpload) return;
              setObjectUrl(undefined);
              onChange({ mode, link: "" });
            }}
          >
            <option value="keep">
              {currentUrl ? "Manter imagem atual" : "Sem imagem"}
            </option>
            <option value="upload" disabled={!canUpload}>
              Enviar arquivo
            </option>
            <option value="link">Colar link</option>
            {currentUrl && <option value="remove">Remover imagem</option>}
          </NativeSelect>
          {!canUpload && (
            <p
              id="asset-image-upload-help"
              className="text-sm text-muted-foreground"
            >
              {inventoryUploadOwnerOnly}
            </p>
          )}
          {canUpload && draft.mode === "upload" && (
            <>
              <Label htmlFor="asset-image-file">Arquivo de imagem</Label>
              <Input
                id="asset-image-file"
                type="file"
                accept={mimeTypes.join(",")}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  setObjectUrl(
                    file && !fileValidation(file)
                      ? { file, url: URL.createObjectURL(file) }
                      : undefined,
                  );
                  onChange({ ...draft, file });
                }}
              />
            </>
          )}
          {draft.mode === "link" && (
            <>
              <Label htmlFor="asset-image-link">Link da imagem</Label>
              <Input
                id="asset-image-link"
                inputMode="url"
                maxLength={2048}
                placeholder="https://…"
                value={draft.link}
                onChange={(event) =>
                  onChange({ ...draft, link: event.target.value })
                }
              />
            </>
          )}
          {anyError && (
            <p role="alert" className="text-sm text-destructive">
              {anyError}
            </p>
          )}
          {error && currentUrl && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onChange(emptyImageDraft())}
            >
              Manter imagem atual
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
