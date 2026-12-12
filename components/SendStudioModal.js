import { useEffect, useMemo, useState } from "react"
import {
  RiCalendarScheduleLine,
  RiCheckLine,
  RiCloseLine,
  RiDownloadLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiLoader4Line,
  RiSendPlaneFill,
  RiSparklingLine,
} from "react-icons/ri"

import { ChannelIcon, StatusPill } from "@/components/ChannelBadge"
import ExifStrip from "@/components/ExifStrip"
import {
  DESTINATIONS,
  buildCameraTags,
  buildDefaultChannelConfig,
  formatHashtags,
  normalizeTagArray,
} from "@/lib/destinations"

function toLocalDateTimeInput(date) {
  const pad = (n) => String(n).padStart(2, "0")
  const d = new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function getPresetDates() {
  const now = new Date()

  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000)

  const tonight = new Date(now)
  tonight.setHours(18, 0, 0, 0)
  if (tonight <= now) {
    tonight.setDate(tonight.getDate() + 1)
  }

  const tomorrowMorning = new Date(now)
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1)
  tomorrowMorning.setHours(9, 0, 0, 0)

  const nextMonday = new Date(now)
  const daysUntilMon = (8 - nextMonday.getDay()) % 7 || 7
  nextMonday.setDate(nextMonday.getDate() + daysUntilMon)
  nextMonday.setHours(10, 0, 0, 0)

  return [
    { label: "In 2 hours", date: inTwoHours },
    { label: "Evening 6:00 PM", date: tonight },
    { label: "Tomorrow 9:00 AM", date: tomorrowMorning },
    { label: "Next Monday 10:00 AM", date: nextMonday },
  ]
}

const STOCK_CATEGORIES = [
  "People",
  "Lifestyle",
  "Fashion & Beauty",
  "Objects",
  "Travel",
  "Architecture",
  "Nature",
  "Food & Drink",
  "Arts & Culture",
  "Business",
]

export default function SendStudioModal({
  image,
  categories = [],
  connectionStatus = null,
  onClose,
  onDispatched,
}) {
  const [channelConfigs, setChannelConfigs] = useState({})
  const [activeChannel, setActiveChannel] = useState("main-website")
  const [syncMasterCopy, setSyncMasterCopy] = useState(true)
  const [includeCameraCredit, setIncludeCameraCredit] = useState(true)

  const [masterTitle, setMasterTitle] = useState("")
  const [masterDescription, setMasterDescription] = useState("")
  const [masterTags, setMasterTags] = useState("")
  const [masterAlt, setMasterAlt] = useState("")
  const [masterLinkUrl, setMasterLinkUrl] = useState("")

  const [scheduleMode, setScheduleMode] = useState("now")
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 2 * 60 * 60 * 1000)),
  )
  const [staggerHours, setStaggerHours] = useState(0)

  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const [dispatchJob, setDispatchJob] = useState(null)
  const [copiedId, setCopiedId] = useState("")

  const presets = useMemo(() => getPresetDates(), [])

  useEffect(() => {
    if (!image) {
      return
    }
    const defaults = connectionStatus?.defaults || {}
    const publicSiteBaseUrl = connectionStatus?.publicSiteBaseUrl || ""
    const initialConfigs = buildDefaultChannelConfig(image, { publicSiteBaseUrl, defaults })

    setChannelConfigs(initialConfigs)
    setMasterTitle(image.title || "")
    setMasterDescription(image.description || "")
    setMasterTags(Array.isArray(image.tags) ? image.tags.join(", ") : "")
    setMasterAlt(image.alt || image.title || "")
    setMasterLinkUrl(initialConfigs.pinterest?.linkUrl || "")
    setActiveChannel("main-website")
    setScheduleMode("now")
    setStaggerHours(0)
    setError("")
    setDispatchJob(null)
  }, [image, connectionStatus])

  useEffect(() => {
    if (!image) {
      return undefined
    }
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !sending) {
        onClose()
      }
    }
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = ""
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [image, sending, onClose])

  if (!image) {
    return null
  }

  const cameraTags = buildCameraTags(image)

  const getSyncedDescription = (baseDesc, channelId) => {
    const cleanDesc = String(baseDesc || "").trim()
    const cameraLine =
      includeCameraCredit && image.camera
        ? `Shot on ${image.camera}${image.exif?.lens ? ` · ${image.exif.lens}` : ""}`
        : ""
    const hashtags = formatHashtags(masterTags)

    if (channelId === "main-website") {
      return cleanDesc
    }
    if (channelId === "shutterstock" || channelId === "adobe-stock") {
      return cleanDesc || masterTitle
    }
    return [cleanDesc, cameraLine, hashtags].filter(Boolean).join("\n\n")
  }

  const applyMasterToChannels = (overrides = {}) => {
    const nextTitle = overrides.title !== undefined ? overrides.title : masterTitle
    const nextDesc = overrides.description !== undefined ? overrides.description : masterDescription
    const nextTags = overrides.tags !== undefined ? overrides.tags : masterTags
    const nextAlt = overrides.alt !== undefined ? overrides.alt : masterAlt
    const nextLink = overrides.linkUrl !== undefined ? overrides.linkUrl : masterLinkUrl
    const nextHashtags = formatHashtags(nextTags)
    const cleanKeywords = normalizeTagArray(nextTags).join(", ")

    setChannelConfigs((prev) => {
      const updated = { ...prev }
      for (const dest of DESTINATIONS) {
        const id = dest.id
        const cur = updated[id] || {}
        const cameraLine =
          includeCameraCredit && image.camera
            ? `Shot on ${image.camera}${image.exif?.lens ? ` · ${image.exif.lens}` : ""}`
            : ""
        const socialText = [String(nextDesc || "").trim(), cameraLine, nextHashtags]
          .filter(Boolean)
          .join("\n\n")

        if (id === "main-website") {
          updated[id] = { ...cur, title: nextTitle, description: nextDesc, tags: cleanKeywords, alt: nextAlt }
        } else if (id === "pinterest") {
          updated[id] = {
            ...cur,
            title: nextTitle,
            description: socialText,
            hashtags: nextHashtags,
            alt: nextAlt,
            linkUrl: nextLink,
          }
        } else if (id === "facebook" || id === "instagram") {
          updated[id] = {
            ...cur,
            title: nextTitle,
            description: socialText,
            hashtags: nextHashtags,
            alt: nextAlt,
          }
        } else if (id === "shutterstock") {
          updated[id] = {
            ...cur,
            title: nextTitle,
            description: String(nextDesc || "").trim() || nextTitle,
            keywords: cleanKeywords,
          }
        } else if (id === "adobe-stock") {
          updated[id] = {
            ...cur,
            title: String(nextTitle || "").slice(0, 200),
            description: String(nextDesc || "").trim() || nextTitle,
            keywords: cleanKeywords,
          }
        }
      }
      return updated
    })
  }

  const handleMasterChange = (field, value) => {
    if (field === "title") {
      setMasterTitle(value)
    } else if (field === "description") {
      setMasterDescription(value)
    } else if (field === "tags") {
      setMasterTags(value)
    } else if (field === "alt") {
      setMasterAlt(value)
    } else if (field === "linkUrl") {
      setMasterLinkUrl(value)
    }

    if (syncMasterCopy) {
      applyMasterToChannels({ [field]: value })
    }
  }

  const insertCameraTags = () => {
    const merged = [...new Set([...normalizeTagArray(masterTags), ...cameraTags])].join(", ")
    setMasterTags(merged)
    if (syncMasterCopy) {
      applyMasterToChannels({ tags: merged })
    } else {
      setChannelConfigs((prev) => ({
        ...prev,
        [activeChannel]: {
          ...prev[activeChannel],
          keywords: merged,
          tags: merged,
          hashtags: formatHashtags(merged),
        },
      }))
    }
  }

  const toggleChannel = (channelId) => {
    setChannelConfigs((prev) => ({
      ...prev,
      [channelId]: {
        ...prev[channelId],
        enabled: !prev[channelId]?.enabled,
      },
    }))
  }

  const setGroupSelection = (filterFn) => {
    setChannelConfigs((prev) => {
      const next = { ...prev }
      for (const dest of DESTINATIONS) {
        next[dest.id] = {
          ...next[dest.id],
          enabled: filterFn(dest),
        }
      }
      return next
    })
  }

  const updateActiveChannelField = (field, value) => {
    setChannelConfigs((prev) => ({
      ...prev,
      [activeChannel]: {
        ...prev[activeChannel],
        [field]: value,
      },
    }))
  }

  const enabledList = DESTINATIONS.filter((dest) => channelConfigs[dest.id]?.enabled)
  const selectedMainCategory = categories.find(
    (cat) => cat.id === channelConfigs["main-website"]?.categoryId,
  )

  const handleCopy = async (key, text) => {
    await navigator.clipboard.writeText(text)
    setCopiedId(key)
    window.setTimeout(() => setCopiedId(""), 2000)
  }

  const downloadCsv = (filename, csvContent) => {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (enabledList.length === 0) {
      setError("Pick at least one destination before sending.")
      return
    }

    setSending(true)
    setError("")

    try {
      const baseDate = scheduleMode === "scheduled" ? new Date(scheduledLocal) : new Date()
      if (Number.isNaN(baseDate.getTime())) {
        throw new Error("Please select a valid schedule date and time.")
      }

      const destinationsPayload = enabledList.map((dest, index) => {
        const config = channelConfigs[dest.id] || {}
        const offsetMs =
          scheduleMode === "scheduled" && staggerHours > 0
            ? index * staggerHours * 60 * 60 * 1000
            : 0
        const targetDate = new Date(baseDate.getTime() + offsetMs)

        return {
          channel: dest.id,
          enabled: true,
          scheduledAt: targetDate.toISOString(),
          payload: {
            ...config,
            description:
              config.description !== undefined
                ? config.description
                : getSyncedDescription(masterDescription, dest.id),
          },
        }
      })

      const response = await fetch("/api/distributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageId: image.id,
          scheduleMode,
          scheduledAt: baseDate.toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles",
          destinations: destinationsPayload,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || "Failed to send distribution")
      }

      setDispatchJob(data)
      if (onDispatched) {
        await onDispatched(data)
      }
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSending(false)
    }
  }

  const currentTabConfig = channelConfigs[activeChannel] || {}

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Send and schedule photograph"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[oklch(14%_0.01_60/0.55)] p-3 backdrop-blur-xs sm:p-6"
      onClick={() => !sending && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-paper)] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[var(--color-rule)] bg-[var(--color-surface)] px-5 py-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <img
              src={image.src}
              alt={image.alt || image.title}
              className="h-14 w-14 shrink-0 rounded-xl border border-[var(--color-rule)] object-cover"
            />
            <div className="min-w-0">
              <p className="font-outlier text-[11px] uppercase tracking-[0.14em] text-[var(--color-muted)]">
                Send &amp; Schedule Studio
              </p>
              <h2 className="font-display truncate text-2xl font-semibold text-[var(--color-ink)]">
                {image.title || "Untitled photograph"}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            aria-label="Close Send Studio"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--color-rule)] text-[var(--color-ink)] transition-colors duration-150 hover:border-[var(--color-ink)] disabled:opacity-50"
          >
            <RiCloseLine size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {dispatchJob ? (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[oklch(75%_0.09_145)] bg-[oklch(95%_0.025_145)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-[var(--color-ink)]">
                      {dispatchJob.scheduleMode === "scheduled"
                        ? "Distribution Scheduled"
                        : "Distribution Dispatched"}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--color-ink-2)]">
                      Processed {dispatchJob.destinations.length} destination
                      {dispatchJob.destinations.length === 1 ? "" : "s"} for {image.title}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-medium text-[var(--color-paper)] transition-colors duration-150 hover:bg-[var(--color-accent)]"
                  >
                    Done
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {dispatchJob.destinations.map((dest) => {
                  const pack = dest.result?.pack
                  return (
                    <div
                      key={dest.channel}
                      className="flex flex-col justify-between rounded-2xl border border-[var(--color-rule)] bg-[var(--color-surface)] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-medium text-[var(--color-ink)]">
                            <ChannelIcon channel={dest.channel} size={17} className="text-[var(--color-accent)]" />
                            <span>{dest.name}</span>
                          </div>
                          <StatusPill status={dest.status} />
                        </div>

                        <p className="mt-2 text-sm text-[var(--color-neutral)]">
                          {dest.result?.message || "Queued."}
                        </p>

                        {dest.scheduledAt ? (
                          <p className="font-outlier mt-1.5 text-[11px] text-[var(--color-muted)]">
                            {new Date(dest.scheduledAt).toLocaleString()}
                          </p>
                        ) : null}
                      </div>

                      {pack ? (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-rule)] pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                dest.channel,
                                pack.caption || `${pack.title}\n\n${pack.description}\n\n${pack.keywords || ""}`,
                              )
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                          >
                            {copiedId === dest.channel ? (
                              <>
                                <RiCheckLine size={14} />
                                Copied
                              </>
                            ) : (
                              <>
                                <RiFileCopyLine size={14} />
                                Copy copy &amp; tags
                              </>
                            )}
                          </button>

                          {pack.csvContent ? (
                            <button
                              type="button"
                              onClick={() =>
                                downloadCsv(`${dest.channel}-${pack.fileName || "metadata"}.csv`, pack.csvContent)
                              }
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                            >
                              <RiDownloadLine size={14} />
                              Download CSV
                            </button>
                          ) : null}

                          {pack.portalUrl ? (
                            <a
                              href={pack.portalUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-paper)] hover:bg-[var(--color-accent)]"
                            >
                              Open Portal
                              <RiExternalLinkLine size={13} />
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <form id="send-studio-form" onSubmit={handleSubmit} className="space-y-7">
              <ExifStrip camera={image.camera} exif={image.exif} />

              {/* Section 1: 6 Destinations */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                      1. Choose destinations ({enabledList.length} of 6 selected)
                    </h3>
                    <p className="text-xs text-[var(--color-muted)]">
                      Send to your portfolio, social channels, and stock licensing platforms together.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setGroupSelection(() => true)}
                      className="rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                    >
                      All 6
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupSelection((d) => d.kind === "social" || d.kind === "portfolio")}
                      className="rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                    >
                      Site + Social
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupSelection((d) => d.kind === "stock")}
                      className="rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                    >
                      Stock Only
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {DESTINATIONS.map((dest) => {
                    const selected = Boolean(channelConfigs[dest.id]?.enabled)
                    const statusInfo = connectionStatus?.channels?.[dest.id]
                    const connected = statusInfo?.connected

                    return (
                      <button
                        key={dest.id}
                        type="button"
                        onClick={() => toggleChannel(dest.id)}
                        className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors duration-150 ${
                          selected
                            ? "border-[var(--color-ink)] bg-[var(--color-surface)] ring-1 ring-[var(--color-ink)]"
                            : "border-[var(--color-rule)] bg-[var(--color-paper-2)] opacity-75 hover:opacity-100"
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            selected
                              ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)]"
                              : "border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink-2)]"
                          }`}
                        >
                          <ChannelIcon channel={dest.id} size={17} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[var(--color-ink)]">
                              {dest.name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                connected
                                  ? "bg-[oklch(94%_0.03_145)] text-[oklch(32%_0.10_145)]"
                                  : "bg-[var(--color-paper-3)] text-[var(--color-neutral)]"
                              }`}
                            >
                              {connected ? "Connected" : "Ready Pack"}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)]">
                            {dest.description}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </section>

              {/* Section 2: Description & Copy Composer */}
              <section className="space-y-4 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-rule)] pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                      2. Write description, keywords &amp; metadata
                    </h3>
                    <p className="text-xs text-[var(--color-muted)]">
                      Compose once or tailor copy per destination tab.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--color-ink-2)]">
                      <input
                        type="checkbox"
                        checked={includeCameraCredit}
                        onChange={(event) => setIncludeCameraCredit(event.target.checked)}
                        className="h-4 w-4 accent-[var(--color-accent)]"
                      />
                      <span>Include camera note on social</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--color-ink-2)]">
                      <input
                        type="checkbox"
                        checked={syncMasterCopy}
                        onChange={(event) => {
                          setSyncMasterCopy(event.target.checked)
                          if (event.target.checked) {
                            applyMasterToChannels()
                          }
                        }}
                        className="h-4 w-4 accent-[var(--color-accent)]"
                      />
                      <span>Sync copy across all 6</span>
                    </label>
                  </div>
                </div>

                {/* Master Quick-Composer */}
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[var(--color-ink-2)]">
                      Title / Headline
                    </span>
                    <input
                      type="text"
                      value={masterTitle}
                      onChange={(event) => handleMasterChange("title", event.target.value)}
                      placeholder="Golden hour portrait in Glendale"
                      className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[var(--color-ink-2)]">
                      Pinterest Backlink URL (optional)
                    </span>
                    <input
                      type="url"
                      value={masterLinkUrl}
                      onChange={(event) => handleMasterChange("linkUrl", event.target.value)}
                      placeholder="https://yourdomain.com/portraits"
                      className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--color-ink-2)]">
                    Description / Caption Story
                  </span>
                  <textarea
                    rows={3}
                    value={masterDescription}
                    onChange={(event) => handleMasterChange("description", event.target.value)}
                    placeholder="Describe the photograph, light, mood, or commercial context…"
                    className="w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 py-2.5 text-sm text-[var(--color-ink)]"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="master-tags-input" className="text-xs font-medium text-[var(--color-ink-2)]">
                      Keywords &amp; Hashtags (comma separated — becomes #hashtags on social &amp; keywords on Shutterstock/Adobe)
                    </label>
                    {cameraTags.length > 0 ? (
                      <button
                        type="button"
                        onClick={insertCameraTags}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-accent)] hover:border-[var(--color-accent)]"
                      >
                        <RiSparklingLine size={12} />
                        Add camera tags ({cameraTags[0]})
                      </button>
                    ) : null}
                  </div>
                  <input
                    id="master-tags-input"
                    type="text"
                    value={masterTags}
                    onChange={(event) => handleMasterChange("tags", event.target.value)}
                    placeholder="portrait, editorial, California, natural light, studio"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
                  />
                </div>

                {/* Per-Destination Fine Tuning */}
                <div className="border-t border-[var(--color-rule)] pt-4">
                  <p className="mb-2.5 text-xs font-medium text-[var(--color-muted)]">
                    Channel-specific settings &amp; preview:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {DESTINATIONS.map((dest) => {
                      const isTab = activeChannel === dest.id
                      const isEnabled = channelConfigs[dest.id]?.enabled
                      return (
                        <button
                          key={dest.id}
                          type="button"
                          onClick={() => setActiveChannel(dest.id)}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                            isTab
                              ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper)]"
                              : "border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                          } ${!isEnabled ? "opacity-45" : ""}`}
                        >
                          <ChannelIcon channel={dest.id} size={14} />
                          <span>{dest.shortName}</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-4 rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4">
                    {activeChannel === "main-website" ? (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-[var(--color-ink-2)]">Category</span>
                          <select
                            value={currentTabConfig.categoryId || ""}
                            onChange={(event) => {
                              updateActiveChannelField("categoryId", event.target.value)
                              updateActiveChannelField("subcategoryId", "")
                            }}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                          >
                            <option value="">Keep current / Hero only</option>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.category}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-[var(--color-ink-2)]">Subcategory</span>
                          <select
                            value={currentTabConfig.subcategoryId || ""}
                            onChange={(event) => updateActiveChannelField("subcategoryId", event.target.value)}
                            disabled={!selectedMainCategory?.subcategories?.length}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm disabled:opacity-50"
                          >
                            <option value="">Main category page</option>
                            {(selectedMainCategory?.subcategories || []).map((sub) => (
                              <option key={sub.id} value={sub.id}>
                                {sub.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex items-center gap-2.5 pt-5 text-sm text-[var(--color-ink)]">
                          <input
                            type="checkbox"
                            checked={Boolean(currentTabConfig.featured)}
                            onChange={(event) => updateActiveChannelField("featured", event.target.checked)}
                            className="h-4 w-4 accent-[var(--color-accent)]"
                          />
                          <span>Feature on homepage hero</span>
                        </label>
                      </div>
                    ) : null}

                    {activeChannel === "pinterest" ? (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-[var(--color-ink-2)]">Pin Title</span>
                            <input
                              type="text"
                              value={currentTabConfig.title || ""}
                              onChange={(event) => updateActiveChannelField("title", event.target.value)}
                              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-[var(--color-ink-2)]">
                              Board ID (optional override)
                            </span>
                            <input
                              type="text"
                              value={currentTabConfig.boardId || ""}
                              onChange={(event) => updateActiveChannelField("boardId", event.target.value)}
                              placeholder="Uses default board from Connections"
                              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                            />
                          </label>
                        </div>
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-[var(--color-ink-2)]">Pin Description</span>
                          <textarea
                            rows={3}
                            value={currentTabConfig.description || ""}
                            onChange={(event) => updateActiveChannelField("description", event.target.value)}
                            className="w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                          />
                        </label>
                      </div>
                    ) : null}

                    {(activeChannel === "facebook" || activeChannel === "instagram") ? (
                      <div className="space-y-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-[var(--color-ink-2)]">
                            {activeChannel === "instagram" ? "Instagram Caption" : "Facebook Post Text"}
                          </span>
                          <textarea
                            rows={3}
                            value={currentTabConfig.description || ""}
                            onChange={(event) => updateActiveChannelField("description", event.target.value)}
                            className="w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                          />
                        </label>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-[var(--color-ink-2)]">Location Tag</span>
                            <input
                              type="text"
                              value={currentTabConfig.location || ""}
                              onChange={(event) => updateActiveChannelField("location", event.target.value)}
                              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                            />
                          </label>
                          {activeChannel === "instagram" ? (
                            <label className="block space-y-1">
                              <span className="text-xs font-medium text-[var(--color-ink-2)]">Alt Text</span>
                              <input
                                type="text"
                                value={currentTabConfig.alt || ""}
                                onChange={(event) => updateActiveChannelField("alt", event.target.value)}
                                className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                              />
                            </label>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {(activeChannel === "shutterstock" || activeChannel === "adobe-stock") ? (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="flex items-center justify-between text-xs font-medium text-[var(--color-ink-2)]">
                              <span>Stock Title</span>
                              <span className="font-outlier text-[11px] text-[var(--color-muted)]">
                                {(currentTabConfig.title || "").length}/200
                              </span>
                            </span>
                            <input
                              type="text"
                              maxLength={200}
                              value={currentTabConfig.title || ""}
                              onChange={(event) => updateActiveChannelField("title", event.target.value)}
                              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-[var(--color-ink-2)]">Stock Category</span>
                            <select
                              value={currentTabConfig.category || "People"}
                              onChange={(event) => updateActiveChannelField("category", event.target.value)}
                              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                            >
                              {STOCK_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="flex items-center justify-between text-xs font-medium text-[var(--color-ink-2)]">
                            <span>Stock Keywords (comma separated)</span>
                            <span className="font-outlier text-[11px] text-[var(--color-muted)]">
                              {normalizeTagArray(currentTabConfig.keywords || "").length} /{" "}
                              {activeChannel === "adobe-stock" ? 49 : 50}
                            </span>
                          </span>
                          <input
                            type="text"
                            value={currentTabConfig.keywords || ""}
                            onChange={(event) => updateActiveChannelField("keywords", event.target.value)}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm"
                          />
                        </label>

                        {activeChannel === "shutterstock" ? (
                          <div className="flex flex-wrap gap-4 pt-1 text-xs">
                            <label className="inline-flex items-center gap-2">
                              <input
                                type="radio"
                                name="shutterstock-license"
                                checked={(currentTabConfig.licenseType || "commercial") === "commercial"}
                                onChange={() => updateActiveChannelField("licenseType", "commercial")}
                                className="accent-[var(--color-accent)]"
                              />
                              <span>Commercial</span>
                            </label>
                            <label className="inline-flex items-center gap-2">
                              <input
                                type="radio"
                                name="shutterstock-license"
                                checked={currentTabConfig.licenseType === "editorial"}
                                onChange={() => updateActiveChannelField("licenseType", "editorial")}
                                className="accent-[var(--color-accent)]"
                              />
                              <span>Editorial</span>
                            </label>
                          </div>
                        ) : (
                          <label className="inline-flex items-center gap-2 pt-1 text-xs text-[var(--color-ink-2)]">
                            <input
                              type="checkbox"
                              checked={Boolean(currentTabConfig.modelRelease)}
                              onChange={(event) => updateActiveChannelField("modelRelease", event.target.checked)}
                              className="h-4 w-4 accent-[var(--color-accent)]"
                            />
                            <span>Model / Property release attached</span>
                          </label>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </section>

              {/* Section 3: Schedule */}
              <section className="space-y-4 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                      3. When to schedule
                    </h3>
                    <p className="text-xs text-[var(--color-muted)]">
                      Publish immediately or queue for a specific date and time.
                    </p>
                  </div>

                  <div className="inline-flex rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] p-1">
                    <button
                      type="button"
                      onClick={() => setScheduleMode("now")}
                      className={`min-h-[36px] rounded-full px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
                        scheduleMode === "now"
                          ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                          : "text-[var(--color-ink-2)]"
                      }`}
                    >
                      Send Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleMode("scheduled")}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
                        scheduleMode === "scheduled"
                          ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                          : "text-[var(--color-ink-2)]"
                      }`}
                    >
                      <RiCalendarScheduleLine size={14} />
                      Schedule Later
                    </button>
                  </div>
                </div>

                {scheduleMode === "scheduled" ? (
                  <div className="space-y-3 border-t border-[var(--color-rule)] pt-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-[var(--color-ink-2)]">
                          Publish Date &amp; Time ({Intl.DateTimeFormat().resolvedOptions().timeZone})
                        </span>
                        <input
                          type="datetime-local"
                          required
                          value={scheduledLocal}
                          onChange={(event) => setScheduledLocal(event.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm text-[var(--color-ink)]"
                        />
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-[var(--color-ink-2)]">
                          Stagger Between Channels
                        </span>
                        <select
                          value={staggerHours}
                          onChange={(event) => setStaggerHours(Number(event.target.value))}
                          className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm text-[var(--color-ink)]"
                        >
                          <option value={0}>All at exact same time</option>
                          <option value={1}>Stagger +1 hour per channel</option>
                          <option value={3}>Stagger +3 hours per channel</option>
                          <option value={24}>Stagger +1 day per channel</option>
                        </select>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {presets.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setScheduledLocal(toLocalDateTimeInput(preset.date))}
                          className="rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-1.5 text-xs text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>

              {error ? (
                <div className="rounded-xl border border-[oklch(72%_0.13_25)] bg-[oklch(95%_0.03_25)] px-4 py-3 text-sm text-[oklch(42%_0.16_25)]">
                  {error}
                </div>
              ) : null}
            </form>
          )}
        </div>

        {/* Sticky Footer */}
        {!dispatchJob ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-rule)] bg-[var(--color-surface)] px-5 py-4 sm:px-7">
            <p className="text-xs text-[var(--color-muted)]">
              {enabledList.length === 0
                ? "Select at least 1 destination."
                : scheduleMode === "scheduled"
                  ? `Scheduled for ${new Date(scheduledLocal).toLocaleString()} across ${enabledList.length} channel${enabledList.length === 1 ? "" : "s"}.`
                  : `Ready to send immediately to ${enabledList.length} destination${enabledList.length === 1 ? "" : "s"}.`}
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={sending}
                onClick={onClose}
                className="min-h-[44px] rounded-full border border-[var(--color-rule-2)] px-5 py-2 text-sm font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="send-studio-form"
                disabled={sending || enabledList.length === 0}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 py-2.5 text-sm font-medium text-[var(--color-paper)] transition-colors duration-150 hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {sending ? (
                  <RiLoader4Line className="animate-spin" size={16} />
                ) : scheduleMode === "scheduled" ? (
                  <RiCalendarScheduleLine size={16} />
                ) : (
                  <RiSendPlaneFill size={16} />
                )}
                <span>
                  {sending
                    ? "Sending…"
                    : scheduleMode === "scheduled"
                      ? `Schedule (${enabledList.length})`
                      : `Send to ${enabledList.length} Places`}
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
