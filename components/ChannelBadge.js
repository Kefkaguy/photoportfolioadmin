import {
  RiCameraLensLine,
  RiCheckLine,
  RiCloseCircleLine,
  RiFacebookCircleLine,
  RiFileTextLine,
  RiGalleryLine,
  RiGlobalLine,
  RiInstagramLine,
  RiPinterestLine,
  RiTimeLine,
} from "react-icons/ri"

export function ChannelIcon({ channel, size = 16, className = "" }) {
  switch (channel) {
    case "main-website":
      return <RiGlobalLine size={size} className={className} aria-hidden="true" />
    case "pinterest":
      return <RiPinterestLine size={size} className={className} aria-hidden="true" />
    case "facebook":
      return <RiFacebookCircleLine size={size} className={className} aria-hidden="true" />
    case "instagram":
      return <RiInstagramLine size={size} className={className} aria-hidden="true" />
    case "shutterstock":
      return <RiCameraLensLine size={size} className={className} aria-hidden="true" />
    case "adobe-stock":
      return <RiGalleryLine size={size} className={className} aria-hidden="true" />
    default:
      return <RiGlobalLine size={size} className={className} aria-hidden="true" />
  }
}

export function StatusPill({ status }) {
  const styles = {
    sent: {
      label: "Sent",
      classes: "border-[oklch(75%_0.09_145)] bg-[oklch(94%_0.03_145)] text-[oklch(32%_0.10_145)]",
      icon: <RiCheckLine size={12} aria-hidden="true" />,
    },
    published: {
      label: "Live",
      classes: "border-[oklch(75%_0.09_145)] bg-[oklch(94%_0.03_145)] text-[oklch(32%_0.10_145)]",
      icon: <RiCheckLine size={12} aria-hidden="true" />,
    },
    scheduled: {
      label: "Scheduled",
      classes: "border-[oklch(75%_0.10_65)] bg-[oklch(95%_0.035_70)] text-[oklch(38%_0.11_55)]",
      icon: <RiTimeLine size={12} aria-hidden="true" />,
    },
    ready_pack: {
      label: "Ready Pack",
      classes: "border-[var(--color-rule-2)] bg-[var(--color-paper-2)] text-[var(--color-ink-2)]",
      icon: <RiFileTextLine size={12} aria-hidden="true" />,
    },
    failed: {
      label: "Failed",
      classes: "border-[oklch(72%_0.13_25)] bg-[oklch(95%_0.03_25)] text-[oklch(42%_0.16_25)]",
      icon: <RiCloseCircleLine size={12} aria-hidden="true" />,
    },
    cancelled: {
      label: "Cancelled",
      classes: "border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-muted)]",
      icon: <RiCloseCircleLine size={12} aria-hidden="true" />,
    },
  }

  const current = styles[status] || styles.ready_pack

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${current.classes}`}
    >
      {current.icon}
      <span>{current.label}</span>
    </span>
  )
}
