import { useEffect, useState } from "react";
import { Package } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";

interface Props {
  path: string | null | undefined;
  className?: string;
  alt?: string;
}

export function WarehouseItemPhoto({ path, className, alt }: Props) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!path) {
      setUrl(null);
      return;
    }
    // If it's already a full URL (legacy), use directly
    if (/^https?:\/\//.test(path)) {
      setUrl(path);
      return;
    }
    supabase.storage
      .from("warehouse-photos")
      .createSignedUrl(path, 60 * 60)
      .then(({ data }) => {
        if (active) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [path]);

  if (!url) {
    return (
      <div className={`flex items-center justify-center bg-muted ${className ?? ""}`}>
        <Package className="h-8 w-8 text-muted-foreground" />
      </div>
    );
  }
  return <img src={url} alt={alt || "Item photo"} className={`object-cover ${className ?? ""}`} />;
}
