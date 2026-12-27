"use client";

import { useEffect, useState } from "react";
import { photoUrl } from "@/lib/sync";
import { cn } from "@/lib/utils";
import type { ProgressPhoto } from "@/lib/types";

export function PhotoThumb({
  photo,
  className,
  onClick,
}: {
  photo: ProgressPhoto;
  className?: string;
  onClick?: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    photoUrl(photo.storage_path).then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
  }, [photo.storage_path]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("relative aspect-[3/4] overflow-hidden rounded-md bg-secondary", className)}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`${photo.pose} on ${photo.taken_on}`} className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="size-full animate-pulse bg-secondary" />
      )}
      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 text-[9px] font-semibold uppercase tracking-wide">
        {photo.pose}
      </span>
    </button>
  );
}
