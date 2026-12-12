import { RiCameraLine } from "react-icons/ri"

import { formatExifBadges } from "@/lib/exif"

export default function ExifStrip({ camera = "", exif = null, compact = false }) {
  const parts = formatExifBadges(camera, exif)

  if (parts.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-3 py-2 text-xs text-[var(--color-muted)]">
        <RiCameraLine size={14} className="shrink-0" aria-hidden="true" />
        <span>No camera EXIF detected — you can type the camera model below.</span>
      </div>
    )
  }

  if (compact) {
    return (
      <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-3 py-1 font-outlier text-[11px] text-[var(--color-ink-2)]">
        <RiCameraLine size={12} className="shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
        <span className="truncate">{parts.join(" · ")}</span>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-ink)]">
          <RiCameraLine size={14} className="text-[var(--color-accent)]" aria-hidden="true" />
          <span>Detected Camera &amp; Exposure</span>
        </div>
        {exif?.width && exif?.height ? (
          <span className="font-outlier text-[11px] text-[var(--color-muted)]">
            {exif.width} × {exif.height}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {parts.map((part) => (
          <span
            key={part}
            className="font-outlier rounded-md border border-[var(--color-rule)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] text-[var(--color-ink-2)]"
          >
            {part}
          </span>
        ))}
      </div>
    </div>
  )
}
