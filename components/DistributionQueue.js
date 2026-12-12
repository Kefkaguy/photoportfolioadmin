import { useState } from "react"
import {
  RiCalendarScheduleLine,
  RiCheckDoubleLine,
  RiCheckLine,
  RiDeleteBin6Line,
  RiDownloadLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiLoader4Line,
  RiPlayListAddLine,
  RiRefreshLine,
  RiSendPlaneLine,
} from "react-icons/ri"

import { ChannelIcon, StatusPill } from "@/components/ChannelBadge"
import ExifStrip from "@/components/ExifStrip"

function toLocalDateTimeInput(date) {
  const pad = (n) => String(n).padStart(2, "0")
  const d = new Date(date || Date.now())
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function DistributionQueue({
  distributions = [],
  loading = false,
  onRefresh,
  onProcessDue,
  onChannelAction,
  onDeleteJob,
  busyKey = "",
}) {
  const [filter, setFilter] = useState("all")
  const [copiedId, setCopiedId] = useState("")
  const [editingSchedule, setEditingSchedule] = useState({})

  const filteredJobs = distributions.filter((job) => {
    if (filter === "all") {
      return true
    }
    return job.destinations.some((dest) => dest.status === filter)
  })

  const counts = distributions.reduce(
    (acc, job) => {
      for (const dest of job.destinations || []) {
        acc.total += 1
        acc[dest.status] = (acc[dest.status] || 0) + 1
      }
      return acc
    },
    { total: 0, scheduled: 0, sent: 0, ready_pack: 0, failed: 0 },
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

  return (
    <section className="space-y-6">
      <div className="rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
        <div className="flex flex-col gap-4 border-b border-[var(--color-rule)] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-outlier text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
              6-Destination Pipeline
            </p>
            <h2 className="font-display mt-1 text-3xl font-semibold text-[var(--color-ink)]">
              Scheduled &amp; Dispatched Queue
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--color-neutral)]">
              Track scheduled portfolio releases, Meta/Pinterest API posts, and ready-to-upload
              Shutterstock &amp; Adobe Stock CSV packs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onProcessDue}
              disabled={busyKey === "process-queue"}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-medium text-[var(--color-paper)] transition-colors duration-150 hover:bg-[var(--color-accent)] disabled:opacity-50"
            >
              {busyKey === "process-queue" ? (
                <RiLoader4Line className="animate-spin" size={16} />
              ) : (
                <RiPlayListAddLine size={16} />
              )}
              Run Due Queue
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
            >
              <RiRefreshLine size={15} />
              Refresh
            </button>
          </div>
        </div>

        {/* Summary & Filters */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: `All (${distributions.length})` },
              { id: "scheduled", label: `Scheduled (${counts.scheduled})` },
              { id: "ready_pack", label: `Ready Packs (${counts.ready_pack})` },
              { id: "sent", label: `Sent (${counts.sent})` },
              { id: "failed", label: `Failed (${counts.failed})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  filter === item.id
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper)]"
                    : "border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] text-sm text-[var(--color-muted)]">
          <RiLoader4Line className="mr-2 animate-spin" size={16} />
          Loading distribution queue…
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-[24px] border border-dashed border-[var(--color-rule-2)] bg-[var(--color-paper-2)] p-8 text-center">
          <RiCalendarScheduleLine size={26} className="mb-2 text-[var(--color-muted)]" />
          <p className="font-display text-2xl font-medium text-[var(--color-ink)]">
            No distribution jobs matching this filter
          </p>
          <p className="mt-1 max-w-md text-sm text-[var(--color-neutral)]">
            Upload a photograph or click Send on any existing portfolio card to schedule or
            dispatch across all 6 channels.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredJobs.map((job) => {
            const snapshot = job.imageSnapshot || {}
            return (
              <article
                key={job.id}
                className="overflow-hidden rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-5 shadow-[0_8px_30px_oklch(20%_0.01_60/0.04)]"
              >
                <div className="flex flex-col gap-4 border-b border-[var(--color-rule)] pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-4">
                    {snapshot.src ? (
                      <img
                        src={snapshot.src}
                        alt={snapshot.title || "Queued photograph"}
                        className="h-16 w-16 shrink-0 rounded-xl border border-[var(--color-rule)] object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-display truncate text-2xl font-semibold text-[var(--color-ink)]">
                        {snapshot.title || "Untitled photograph"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {snapshot.camera ? (
                          <ExifStrip camera={snapshot.camera} exif={snapshot.exif} compact />
                        ) : null}
                        {job.createdAt ? (
                          <span className="font-outlier text-[11px] text-[var(--color-muted)]">
                            Created {new Date(job.createdAt).toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteJob(job.id)}
                    disabled={busyKey === `delete-job-${job.id}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-full border border-[oklch(75%_0.10_25)] px-3.5 py-1.5 text-xs font-medium text-[oklch(45%_0.15_25)] hover:bg-[oklch(95%_0.03_25)] disabled:opacity-50 sm:self-center"
                  >
                    <RiDeleteBin6Line size={14} />
                    Remove Record
                  </button>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {job.destinations.map((dest) => {
                    const key = `${job.id}-${dest.channel}`
                    const isBusy = busyKey === `channel-${key}`
                    const pack = dest.result?.pack
                    const editValue = editingSchedule[key]

                    return (
                      <div
                        key={dest.channel}
                        className="flex flex-col justify-between rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-semibold text-sm text-[var(--color-ink)]">
                              <ChannelIcon channel={dest.channel} size={16} className="text-[var(--color-accent)]" />
                              <span>{dest.name}</span>
                            </div>
                            <StatusPill status={dest.status} />
                          </div>

                          <p className="text-xs leading-relaxed text-[var(--color-neutral)]">
                            {dest.result?.message || dest.payload?.description || "Ready"}
                          </p>

                          {dest.scheduledAt ? (
                            <p className="font-outlier text-[11px] text-[var(--color-muted)]">
                              {dest.status === "scheduled" ? "Scheduled for: " : "Timestamp: "}
                              {new Date(dest.scheduledAt).toLocaleString()}
                            </p>
                          ) : null}

                          {dest.payload?.title ? (
                            <p className="truncate text-xs text-[var(--color-ink-2)]">
                              <span className="font-medium">Title:</span> {dest.payload.title}
                            </p>
                          ) : null}
                        </div>

                        <div className="mt-4 space-y-2 border-t border-[var(--color-rule)] pt-3">
                          {editValue !== undefined ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="datetime-local"
                                value={editValue}
                                onChange={(event) =>
                                  setEditingSchedule((prev) => ({
                                    ...prev,
                                    [key]: event.target.value,
                                  }))
                                }
                                className="min-h-[36px] flex-1 rounded-lg border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-2 text-xs"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  await onChannelAction(job.id, dest.channel, "reschedule", {
                                    scheduledAt: new Date(editValue).toISOString(),
                                  })
                                  setEditingSchedule((prev) => {
                                    const next = { ...prev }
                                    delete next[key]
                                    return next
                                  })
                                }}
                                className="rounded-full bg-[var(--color-ink)] px-3 py-1.5 text-xs font-medium text-[var(--color-paper)]"
                              >
                                Save
                              </button>
                            </div>
                          ) : null}

                          <div className="flex flex-wrap gap-1.5">
                            {(dest.status === "scheduled" || dest.status === "failed") ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onChannelAction(job.id, dest.channel, "send_now")}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--color-ink)] px-3 py-1 text-xs font-medium text-[var(--color-paper)] hover:bg-[var(--color-accent)] disabled:opacity-50"
                              >
                                {isBusy ? <RiLoader4Line className="animate-spin" size={12} /> : <RiSendPlaneLine size={12} />}
                                Send Now
                              </button>
                            ) : null}

                            {dest.status === "scheduled" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingSchedule((prev) => ({
                                    ...prev,
                                    [key]: toLocalDateTimeInput(dest.scheduledAt),
                                  }))
                                }
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                              >
                                Reschedule
                              </button>
                            ) : null}

                            {dest.status === "ready_pack" ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onChannelAction(job.id, dest.channel, "mark_posted")}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[oklch(75%_0.09_145)] bg-[oklch(94%_0.03_145)] px-3 py-1 text-xs font-medium text-[oklch(32%_0.10_145)]"
                              >
                                <RiCheckDoubleLine size={13} />
                                Mark Posted
                              </button>
                            ) : null}

                            {pack ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    key,
                                    pack.caption ||
                                      `${pack.title}\n\n${pack.description}\n\n${pack.keywords || ""}`,
                                  )
                                }
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                              >
                                {copiedId === key ? <RiCheckLine size={13} /> : <RiFileCopyLine size={13} />}
                                {copiedId === key ? "Copied" : "Copy Text"}
                              </button>
                            ) : null}

                            {pack?.csvContent ? (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadCsv(`${dest.channel}-${pack.fileName || "metadata"}.csv`, pack.csvContent)
                                }
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                              >
                                <RiDownloadLine size={13} />
                                CSV
                              </button>
                            ) : null}

                            {(dest.result?.externalUrl || pack?.portalUrl) ? (
                              <a
                                href={dest.result?.externalUrl || pack?.portalUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                              >
                                Open
                                <RiExternalLinkLine size={12} />
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
