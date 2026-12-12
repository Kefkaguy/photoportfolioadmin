import { useEffect, useState } from "react"
import { RiCheckLine, RiLoader4Line, RiSave3Line, RiShieldKeyholeLine } from "react-icons/ri"

import { ChannelIcon } from "@/components/ChannelBadge"
import { DESTINATIONS } from "@/lib/destinations"

export default function ConnectionsPanel({ connectionStatus, onSave, busy = false }) {
  const [form, setForm] = useState({
    publicSiteBaseUrl: "",
    pinterestBoardId: "",
    pinterestAccessToken: "",
    metaPageId: "",
    metaIgUserId: "",
    metaAccessToken: "",
    shutterstockWebhookUrl: "",
    shutterstockApiToken: "",
    adobeStockWebhookUrl: "",
  })

  useEffect(() => {
    if (!connectionStatus) {
      return
    }
    setForm((prev) => ({
      ...prev,
      publicSiteBaseUrl: connectionStatus.publicSiteBaseUrl || "",
      pinterestBoardId: connectionStatus.defaults?.pinterestBoardId || "",
      metaPageId: connectionStatus.defaults?.metaPageId || "",
      metaIgUserId: connectionStatus.defaults?.metaIgUserId || "",
      shutterstockWebhookUrl: connectionStatus.defaults?.shutterstockWebhookUrl || "",
      adobeStockWebhookUrl: connectionStatus.defaults?.adobeStockWebhookUrl || "",
    }))
  }, [connectionStatus])

  const handleSubmit = async (event) => {
    event.preventDefault()
    await onSave(form)
    setForm((prev) => ({
      ...prev,
      pinterestAccessToken: "",
      metaAccessToken: "",
      shutterstockApiToken: "",
    }))
  }

  return (
    <section className="space-y-6">
      <div className="rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
        <p className="font-outlier text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
          Channel Connections
        </p>
        <h2 className="font-display mt-1 text-3xl font-semibold text-[var(--color-ink)]">
          6-Destination API &amp; Webhook Setup
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-neutral)]">
          Main Website publishing works directly through MongoDB &amp; S3. Add your Pinterest,
          Meta (Facebook + Instagram), Shutterstock, or Adobe Stock API credentials or automation
          webhooks below (or via <code className="font-outlier text-xs">.env</code>). Channels
          without tokens automatically generate ready-to-upload submission packs and CSV files.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DESTINATIONS.map((dest) => {
            const info = connectionStatus?.channels?.[dest.id]
            return (
              <div
                key={dest.id}
                className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--color-ink)]">
                    <ChannelIcon channel={dest.id} size={16} className="text-[var(--color-accent)]" />
                    <span>{dest.name}</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      info?.connected
                        ? "bg-[oklch(94%_0.03_145)] text-[oklch(32%_0.10_145)]"
                        : "bg-[var(--color-paper-3)] text-[var(--color-neutral)]"
                    }`}
                  >
                    {info?.connected ? <RiCheckLine size={12} /> : null}
                    {info?.connected ? "Connected" : "Ready Pack"}
                  </span>
                </div>
                <p className="font-outlier mt-2 text-[11px] text-[var(--color-muted)]">
                  {info?.mode || dest.accentLabel}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-neutral)]">
                  {info?.detail || dest.description}
                </p>
              </div>
            )
          })}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6"
      >
        <div className="flex items-center gap-2 border-b border-[var(--color-rule)] pb-4">
          <RiShieldKeyholeLine size={18} className="text-[var(--color-accent)]" />
          <div>
            <h3 className="text-base font-semibold text-[var(--color-ink)]">
              Saved Defaults &amp; Optional API Credentials
            </h3>
            <p className="text-xs text-[var(--color-muted)]">
              Leave secret token inputs blank to keep existing saved values or environment variables.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <label className="block space-y-1.5 md:col-span-2">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">
              Public Portfolio URL (used for Pinterest Pin backlinks)
            </span>
            <input
              type="url"
              value={form.publicSiteBaseUrl}
              onChange={(event) => setForm((p) => ({ ...p, publicSiteBaseUrl: event.target.value }))}
              placeholder="https://armangaboyan.com"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">
              Pinterest Default Board ID
            </span>
            <input
              type="text"
              value={form.pinterestBoardId}
              onChange={(event) => setForm((p) => ({ ...p, pinterestBoardId: event.target.value }))}
              placeholder="e.g. 92837492837492"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--color-ink-2)]">
              <span>Pinterest Access Token (OAuth v5)</span>
              {connectionStatus?.channels?.pinterest?.tokenHint ? (
                <span className="font-outlier text-[11px] text-[var(--color-muted)]">
                  Saved: {connectionStatus.channels.pinterest.tokenHint}
                </span>
              ) : null}
            </span>
            <input
              type="password"
              value={form.pinterestAccessToken}
              onChange={(event) => setForm((p) => ({ ...p, pinterestAccessToken: event.target.value }))}
              placeholder="pina_... (optional if set in .env)"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">
              Facebook Page ID
            </span>
            <input
              type="text"
              value={form.metaPageId}
              onChange={(event) => setForm((p) => ({ ...p, metaPageId: event.target.value }))}
              placeholder="e.g. 1049281726354"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">
              Instagram Business Account ID
            </span>
            <input
              type="text"
              value={form.metaIgUserId}
              onChange={(event) => setForm((p) => ({ ...p, metaIgUserId: event.target.value }))}
              placeholder="e.g. 17841400123456"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-2">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--color-ink-2)]">
              <span>Meta Graph Page Access Token (shared for Facebook &amp; Instagram)</span>
              {connectionStatus?.channels?.facebook?.tokenHint ? (
                <span className="font-outlier text-[11px] text-[var(--color-muted)]">
                  Saved: {connectionStatus.channels.facebook.tokenHint}
                </span>
              ) : null}
            </span>
            <input
              type="password"
              value={form.metaAccessToken}
              onChange={(event) => setForm((p) => ({ ...p, metaAccessToken: event.target.value }))}
              placeholder="EAAG... (optional if set in .env)"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">
              Shutterstock Automation / SFTP Bridge Webhook URL
            </span>
            <input
              type="url"
              value={form.shutterstockWebhookUrl}
              onChange={(event) => setForm((p) => ({ ...p, shutterstockWebhookUrl: event.target.value }))}
              placeholder="https://hook.make.com/... or custom endpoint"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">
              Adobe Stock Automation / SFTP Bridge Webhook URL
            </span>
            <input
              type="url"
              value={form.adobeStockWebhookUrl}
              onChange={(event) => setForm((p) => ({ ...p, adobeStockWebhookUrl: event.target.value }))}
              placeholder="https://hook.make.com/... or SFTP bridge"
              className="min-h-[44px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3.5 text-sm"
            />
          </label>
        </div>

        <div className="flex justify-end border-t border-[var(--color-rule)] pt-4">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 py-2.5 text-sm font-medium text-[var(--color-paper)] transition-colors duration-150 hover:bg-[var(--color-accent)] disabled:opacity-50"
          >
            {busy ? <RiLoader4Line className="animate-spin" size={16} /> : <RiSave3Line size={16} />}
            Save Connection Settings
          </button>
        </div>
      </form>
    </section>
  )
}
