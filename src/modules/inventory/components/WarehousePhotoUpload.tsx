import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Upload, X, ImageIcon, Loader2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath } from "@/shared/api/org";
import { toast } from "sonner";

interface WarehousePhotoUploadProps {
  /** Stored value: storage path inside the warehouse-photos bucket */
  value?: string | null;
  onChange: (path: string | null) => void;
}

export function WarehousePhotoUpload({ value, onChange }: WarehousePhotoUploadProps) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (!value) {
      setPreviewUrl(null);
      return;
    }
    supabase.storage
      .from("warehouse-photos")
      .createSignedUrl(value, 60 * 60)
      .then(({ data }) => {
        if (active) setPreviewUrl(data?.signedUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [value]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Max image size is 5MB");
      return;
    }

    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = await orgFilePath(`${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`);

      const { error } = await supabase.storage
        .from("warehouse-photos")
        .upload(path, file, { upsert: false });
      if (error) throw error;

      // Remove the previous photo, if any
      if (value) {
        await supabase.storage.from("warehouse-photos").remove([value]);
      }

      onChange(path);
      toast.success("Photo uploaded");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to upload photo");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removePhoto = async () => {
    if (value) {
      await supabase.storage.from("warehouse-photos").remove([value]);
    }
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />
      {previewUrl ? (
        <div className="relative aspect-square w-40 rounded-lg overflow-hidden border bg-muted group">
          <img
            src={previewUrl}
            alt="Item photo"
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={removePhoto}
            className="absolute top-1 right-1 p-1 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="aspect-square w-40 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border hover:border-primary/50 transition-colors bg-muted/30"
        >
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          ) : (
            <>
              <ImageIcon className="h-6 w-6 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">{t("inv.addPhoto")}</span>
            </>
          )}
        </button>
      )}
      {previewUrl && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          <Upload className="h-3 w-3 mr-1" />
          Replace
        </Button>
      )}
    </div>
  );
}
