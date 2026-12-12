import Head from "next/head"
import { useEffect, useState } from "react"
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiCalendarScheduleLine,
  RiCameraLine,
  RiCloseLine,
  RiDeleteBin6Line,
  RiExternalLinkLine,
  RiLinkM,
  RiLoader4Line,
  RiPriceTag3Line,
  RiRefreshLine,
  RiSave3Line,
  RiSendPlaneFill,
  RiStarFill,
  RiUploadCloud2Line,
} from "react-icons/ri"

import { StatusPill } from "@/components/ChannelBadge"
import ConnectionsPanel from "@/components/ConnectionsPanel"
import DistributionQueue from "@/components/DistributionQueue"
import ExifStrip from "@/components/ExifStrip"
import SendStudioModal from "@/components/SendStudioModal"
import { extractImageMetadata } from "@/lib/exif"

async function parseApiResponse(response) {
  const contentType = response.headers.get("content-type") || ""
  const isJson = contentType.includes("application/json")
  const payload = isJson ? await response.json() : await response.text()

  if (!response.ok) {
    const message =
      isJson && payload?.error
        ? payload.error
        : typeof payload === "string" && payload.trim().startsWith("<")
          ? `Request failed with ${response.status}. Check the server logs.`
          : typeof payload === "string" && payload.trim()
            ? payload
            : `Request failed with ${response.status}.`

    throw new Error(message)
  }

  return payload
}

function defaultImageForm() {
  return {
    title: "",
    alt: "",
    description: "",
    aspectRatio: "4/5",
    file: null,
    previewUrl: "",
    subcategoryId: "",
    tags: "",
    camera: "",
    exif: null,
    analyzingExif: false,
  }
}

function defaultEditForm(image) {
  return {
    title: image.title || "",
    alt: image.alt || "",
    description: image.description || "",
    aspectRatio: image.aspectRatio || "4/5",
    subcategoryId: image.subcategoryId || "",
    tags: Array.isArray(image.tags) ? image.tags.map((tag) => `#${tag}`).join(", ") : "",
    camera: image.camera || image.exif?.cameraDisplay || "",
  }
}

function getSubcategoryImageCount(category, subcategoryId) {
  return (category.items || []).filter((image) => image.subcategoryId === subcategoryId).length
}

function getUploadTargetLabel(category, subcategory) {
  return category ? (subcategory ? `/${category.slug}/${subcategory.slug}` : `/${category.slug}`) : ""
}

function ConfirmModal({ action, busy, onCancel, onConfirm }) {
  if (!action) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[oklch(14%_0.01_60/0.5)] px-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="font-outlier text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
              Confirm action
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--color-ink)]">
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-rule)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)] disabled:opacity-50"
          >
            <RiCloseLine size={16} />
          </button>
        </div>

        <p className="text-sm leading-7 text-[var(--color-neutral)]">{action.message}</p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] rounded-full border border-[var(--color-rule-2)] px-5 py-2 text-sm font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[oklch(50%_0.18_25)] px-5 py-2 text-sm font-medium text-[var(--color-accent-ink)] hover:bg-[oklch(44%_0.18_25)] disabled:opacity-50"
          >
            {busy ? <RiLoader4Line className="animate-spin" size={16} /> : null}
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

function SubcategoryField({ item, onChange, onRemove, disabled }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        value={item.name}
        onChange={(event) => onChange(item.id, event.target.value)}
        placeholder="Subcategory name"
        className="min-h-[40px] flex-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-4 py-2 text-sm text-[var(--color-ink)]"
      />
      <span className="font-outlier rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-1.5 text-[11px] text-[var(--color-muted)]">
        /{item.slug || "slug"}
      </span>
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        disabled={disabled}
        aria-label={`Remove ${item.name || "subcategory"}`}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[oklch(75%_0.10_25)] text-[oklch(45%_0.15_25)] hover:bg-[oklch(95%_0.03_25)] disabled:opacity-50"
      >
        <RiDeleteBin6Line size={15} />
      </button>
    </div>
  )
}

function ImageCard({
  image,
  form,
  subcategories,
  busy,
  onChange,
  onSave,
  onDelete,
  onSend,
  badge,
  action,
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-paper)]">
      <div className="relative bg-[var(--color-paper-3)]" style={{ aspectRatio: image.aspectRatio || "4/5" }}>
        <img src={image.src} alt={image.alt} className="h-full w-full object-cover" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {badge ? (
            <span className="rounded-full bg-[oklch(15%_0.01_60/0.78)] px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-paper)] backdrop-blur-xs">
              {badge}
            </span>
          ) : null}
          {image.status === "scheduled" ? <StatusPill status="scheduled" /> : null}
        </div>
        {action ? <div className="absolute right-3 top-3">{action}</div> : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <ExifStrip camera={image.camera} exif={image.exif} compact />

        {image.status === "scheduled" && image.publishAt ? (
          <p className="font-outlier text-[11px] text-[oklch(38%_0.11_55)]">
            Scheduled live: {new Date(image.publishAt).toLocaleString()}
          </p>
        ) : null}

        <input
          type="text"
          value={form.title}
          onChange={(event) => onChange(image.id, "title", event.target.value)}
          placeholder="Image title"
          className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
        />
        <input
          type="text"
          value={form.alt}
          onChange={(event) => onChange(image.id, "alt", event.target.value)}
          placeholder="Alt text"
          className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
        />
        <textarea
          value={form.description}
          onChange={(event) => onChange(image.id, "description", event.target.value)}
          placeholder="Description"
          rows={2}
          className="w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)]"
        />

        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={form.camera}
            onChange={(event) => onChange(image.id, "camera", event.target.value)}
            placeholder="Camera (e.g. Sony α7R V)"
            className="min-h-[40px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-ink)]"
          />
          <input
            type="text"
            value={form.aspectRatio}
            onChange={(event) => onChange(image.id, "aspectRatio", event.target.value)}
            placeholder="Aspect ratio"
            className="min-h-[40px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-ink)]"
          />
        </div>

        {subcategories.length > 0 ? (
          <select
            value={form.subcategoryId}
            onChange={(event) => onChange(image.id, "subcategoryId", event.target.value)}
            className="min-h-[40px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)]"
          >
            <option value="">No subcategory</option>
            {subcategories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        ) : null}

        <input
          type="text"
          value={form.tags}
          onChange={(event) => onChange(image.id, "tags", event.target.value)}
          placeholder="Tags, e.g. #Portrait, #Editorial"
          className="min-h-[40px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2 text-xs text-[var(--color-ink)]"
        />

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-rule)] pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSend(image)}
              disabled={busy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--color-accent)] px-4 py-1.5 text-xs font-medium text-[var(--color-accent-ink)] transition-colors duration-150 hover:opacity-90 disabled:opacity-50"
            >
              <RiSendPlaneFill size={13} />
              Send
            </button>
            <a
              href={image.src}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${image.title} source`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
            >
              <RiExternalLinkLine size={14} />
            </a>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onSave(image.id)}
              disabled={busy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-paper)] hover:opacity-90 disabled:opacity-50"
            >
              <RiSave3Line size={14} />
              Save
            </button>
            <button
              type="button"
              onClick={() => onDelete(image.id)}
              disabled={busy}
              aria-label={`Delete ${image.title}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[oklch(75%_0.10_25)] text-[oklch(45%_0.15_25)] hover:bg-[oklch(95%_0.03_25)] disabled:opacity-50"
            >
              <RiDeleteBin6Line size={14} />
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

function UploadDropForm({
  form,
  onFieldChange,
  onFileSelect,
  onSubmit,
  busy,
  headerSlot,
  destinationSlot,
  submitLabel = "Save to Portfolio",
  submitAndSendLabel = "Upload & Send to 6 Places",
}) {
  return (
    <form
      onSubmit={(event) => onSubmit(event, false)}
      className="rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-paper)] p-5"
    >
      {headerSlot}

      <div className="space-y-3.5">
        {destinationSlot}

        <label className="block cursor-pointer rounded-2xl border border-dashed border-[var(--color-rule-2)] bg-[var(--color-surface)] p-4 text-sm text-[var(--color-neutral)] transition-colors hover:border-[var(--color-ink)]">
          <span className="mb-2 flex items-center justify-between font-medium text-[var(--color-ink)]">
            <span>{form.file ? form.file.name : "Choose photograph file"}</span>
            <RiUploadCloud2Line size={18} className="text-[var(--color-accent)]" />
          </span>
          <input
            required
            type="file"
            accept="image/*"
            onChange={(event) => onFileSelect(event.target.files?.[0] || null)}
            className="block w-full text-xs text-[var(--color-muted)]"
            disabled={busy}
          />
        </label>

        {form.previewUrl ? (
          <div className="overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-surface)] p-2">
            <img
              src={form.previewUrl}
              alt="Selected upload preview"
              className="max-h-52 w-full rounded-lg object-contain"
            />
          </div>
        ) : null}

        {form.analyzingExif ? (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
            <RiLoader4Line className="animate-spin" size={14} />
            Reading camera &amp; lens EXIF metadata…
          </div>
        ) : form.file ? (
          <ExifStrip camera={form.camera} exif={form.exif} />
        ) : null}

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[var(--color-ink-2)]">Title</span>
          <input
            required
            type="text"
            value={form.title}
            onChange={(event) => onFieldChange("title", event.target.value)}
            placeholder="Frame title"
            className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)]">
              <RiCameraLine size={13} />
              Camera Body
            </span>
            <input
              type="text"
              value={form.camera}
              onChange={(event) => onFieldChange("camera", event.target.value)}
              placeholder="Auto-detected from EXIF"
              className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--color-ink-2)]">Aspect Ratio</span>
            <input
              type="text"
              value={form.aspectRatio}
              onChange={(event) => onFieldChange("aspectRatio", event.target.value)}
              placeholder="e.g. 4/5 or 3/2"
              className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)]"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[var(--color-ink-2)]">Description</span>
          <textarea
            value={form.description}
            onChange={(event) => onFieldChange("description", event.target.value)}
            placeholder="Story, lighting notes, or caption"
            rows={3}
            className="w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)]"
          />
        </label>

        <label className="block space-y-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)]">
            <RiPriceTag3Line size={13} />
            Tags / Keywords
          </span>
          <input
            type="text"
            value={form.tags}
            onChange={(event) => onFieldChange("tags", event.target.value)}
            placeholder="portrait, editorial, studio, California"
            className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[var(--color-ink-2)]">Alt Text</span>
          <input
            type="text"
            value={form.alt}
            onChange={(event) => onFieldChange("alt", event.target.value)}
            placeholder="Accessibility description (defaults to title)"
            className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)]"
          />
        </label>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={busy || form.analyzingExif}
            onClick={(event) => onSubmit(event, true)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-[var(--color-accent-ink)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? <RiLoader4Line className="animate-spin" size={16} /> : <RiSendPlaneFill size={15} />}
            <span>{submitAndSendLabel}</span>
          </button>

          <button
            type="submit"
            disabled={busy || form.analyzingExif}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RiAddLine size={15} />
            <span>{submitLabel}</span>
          </button>
        </div>
      </div>
    </form>
  )
}

function CategoryEditor({
  category,
  imageForm,
  imageEditForms,
  onImageFormChange,
  onFileSelect,
  onImageEditFormChange,
  onCategorySave,
  onCategoryDelete,
  onImageCreate,
  onImageSave,
  onImageDelete,
  onSendImage,
  busy,
}) {
  const [draftName, setDraftName] = useState(category.category)
  const [draftDescription, setDraftDescription] = useState(category.description || "")
  const [draftIconSrc, setDraftIconSrc] = useState(category.iconSrc || "")
  const [draftIconS3Key, setDraftIconS3Key] = useState(category.iconS3Key || "")
  const [draftIconFile, setDraftIconFile] = useState(null)
  const [draftSubcategories, setDraftSubcategories] = useState(category.subcategories || [])
  const [newSubcategory, setNewSubcategory] = useState("")
  const [collapsed, setCollapsed] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  const selectedSubcategory =
    category.subcategories.find((item) => item.id === imageForm.subcategoryId) || null
  const uploadTargetLabel = getUploadTargetLabel(category, selectedSubcategory)

  useEffect(() => {
    setDraftName(category.category)
    setDraftDescription(category.description || "")
    setDraftIconSrc(category.iconSrc || "")
    setDraftIconS3Key(category.iconS3Key || "")
    setDraftIconFile(null)
    setDraftSubcategories(category.subcategories || [])
  }, [category.category, category.description, category.iconSrc, category.iconS3Key, category.subcategories])

  const updateSubcategory = (subcategoryId, value) => {
    setDraftSubcategories((current) =>
      current.map((item) =>
        item.id === subcategoryId
          ? {
              ...item,
              name: value,
              slug: value
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, ""),
            }
          : item,
      ),
    )
  }

  const removeSubcategory = (subcategoryId) => {
    setDraftSubcategories((current) => current.filter((item) => item.id !== subcategoryId))
  }

  const addSubcategory = () => {
    const name = newSubcategory.trim()
    if (!name) {
      return
    }
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
    setDraftSubcategories((current) => [
      ...current,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        slug,
      },
    ])
    setNewSubcategory("")
  }

  return (
    <section className="rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 shadow-[0_8px_30px_oklch(20%_0.01_60/0.04)]">
      <div className={`flex flex-col gap-4 ${collapsed ? "" : "border-b border-[var(--color-rule)] pb-5"}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="font-display text-3xl font-semibold text-[var(--color-ink)]">
                {category.category}
              </h2>
              <span className="font-outlier text-xs text-[var(--color-muted)]">
                /{category.slug} · {category.items.length} frame{category.items.length === 1 ? "" : "s"}
              </span>
            </div>
            {category.description ? (
              <p className="mt-1 max-w-2xl text-sm text-[var(--color-neutral)]">{category.description}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettings((current) => !current)}
              className="min-h-[40px] rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-4 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
            >
              {showSettings ? "Hide Category Settings" : "Edit Category & Subcategories"}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((current) => !current)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-4 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
            >
              {collapsed ? <RiArrowDownSLine size={16} /> : <RiArrowUpSLine size={16} />}
              {collapsed ? "Expand" : "Collapse"}
            </button>
            <button
              type="button"
              onClick={() => onCategoryDelete(category.id, category.category)}
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[oklch(75%_0.10_25)] px-4 py-1.5 text-xs font-medium text-[oklch(45%_0.15_25)] hover:bg-[oklch(95%_0.03_25)] disabled:opacity-50"
            >
              <RiDeleteBin6Line size={14} />
              Delete
            </button>
          </div>
        </div>

        {!collapsed && showSettings ? (
          <div className="space-y-4 rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-paper)] p-5">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--color-ink-2)]">Category Name</span>
                  <input
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-4 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--color-ink-2)]">Series Description</span>
                  <textarea
                    value={draftDescription}
                    onChange={(event) => setDraftDescription(event.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-4 py-2.5 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-4 rounded-xl border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-center">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                  {draftIconSrc ? (
                    <img src={draftIconSrc} alt={`${category.category} cover`} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[11px] uppercase tracking-[0.12em] text-[var(--color-muted)]">
                      No cover
                    </div>
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <p className="text-xs font-semibold text-[var(--color-ink)]">
                    Homepage Series Cover Image
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null
                      setDraftIconFile(file)
                      if (file) {
                        setDraftIconSrc(URL.createObjectURL(file))
                      }
                    }}
                    className="block w-full text-xs text-[var(--color-muted)]"
                  />
                  {draftIconSrc ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftIconSrc("")
                        setDraftIconS3Key("")
                        setDraftIconFile(null)
                      }}
                      className="text-xs text-[oklch(45%_0.15_25)] hover:underline"
                    >
                      Remove cover image
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--color-rule)] pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Subcategories ({draftSubcategories.length})
                </h3>
              </div>
              <div className="space-y-2">
                {draftSubcategories.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <SubcategoryField
                      item={item}
                      onChange={updateSubcategory}
                      onRemove={removeSubcategory}
                      disabled={busy}
                    />
                    <p className="font-outlier pl-2 text-[11px] text-[var(--color-muted)]">
                      {getSubcategoryImageCount(category, item.id)} frame
                      {getSubcategoryImageCount(category, item.id) === 1 ? "" : "s"}
                    </p>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newSubcategory}
                    onChange={(event) => setNewSubcategory(event.target.value)}
                    placeholder="Add subcategory, e.g. Editorial Studio"
                    className="min-h-[40px] flex-1 rounded-full border border-dashed border-[var(--color-rule-2)] bg-[var(--color-surface)] px-4 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addSubcategory}
                    disabled={busy}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--color-rule-2)] bg-[var(--color-surface)] px-4 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                  >
                    <RiAddLine size={14} />
                    Add
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() =>
                  onCategorySave(category.id, {
                    categoryName: draftName,
                    categoryDescription: draftDescription,
                    subcategories: draftSubcategories,
                    iconSrc: draftIconSrc,
                    iconS3Key: draftIconS3Key,
                    iconFile: draftIconFile,
                    existingIconS3Key: category.iconS3Key || "",
                  })
                }
                disabled={busy}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--color-ink)] px-5 py-2 text-sm font-medium text-[var(--color-paper)] hover:bg-[var(--color-accent)] disabled:opacity-50"
              >
                <RiSave3Line size={15} />
                Save Category Changes
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {!collapsed ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <UploadDropForm
            form={imageForm}
            busy={busy}
            onFieldChange={(field, value) => onImageFormChange(category.id, field, value)}
            onFileSelect={(file) => onFileSelect(category.id, file)}
            onSubmit={(event, openSend) => onImageCreate(event, category.id, openSend)}
            headerSlot={
              <div className="mb-4">
                <h3 className="font-display text-2xl font-semibold text-[var(--color-ink)]">
                  Submit Photograph
                </h3>
                <p className="text-xs text-[var(--color-muted)]">
                  Auto-detects camera EXIF &amp; sends to {uploadTargetLabel} or all 6 channels.
                </p>
              </div>
            }
            destinationSlot={
              <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-surface)] p-3">
                <p className="font-outlier text-[11px] uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Target Route: {uploadTargetLabel}
                </p>
                {category.subcategories.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onImageFormChange(category.id, "subcategoryId", "")}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        !imageForm.subcategoryId
                          ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                          : "border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)]"
                      }`}
                    >
                      Main category
                    </button>
                    {category.subcategories.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onImageFormChange(category.id, "subcategoryId", item.id)}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                          imageForm.subcategoryId === item.id
                            ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                            : "border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)]"
                        }`}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            }
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
            {category.items.map((image) => (
              <ImageCard
                key={image.id}
                image={image}
                form={imageEditForms[image.id] || defaultEditForm(image)}
                subcategories={category.subcategories}
                busy={busy}
                onChange={onImageEditFormChange}
                onSave={onImageSave}
                onDelete={onImageDelete}
                onSend={onSendImage}
                badge={image.featured ? "Featured" : null}
              />
            ))}

            {category.items.length === 0 ? (
              <div className="col-span-full flex min-h-[240px] items-center justify-center rounded-[20px] border border-dashed border-[var(--color-rule-2)] bg-[var(--color-paper)] p-6 text-center text-sm text-[var(--color-muted)]">
                No photographs in {category.category} yet. Upload one on the left to begin.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}

function FeaturedEditor({
  featuredImages,
  featuredForm,
  imageEditForms,
  onFeaturedFormChange,
  onFeaturedFileSelect,
  onFeaturedImageCreate,
  onImageEditFormChange,
  onImageSave,
  onImageUnfeature,
  onImageDelete,
  onSendImage,
  busy,
}) {
  return (
    <section className="rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 shadow-[0_8px_30px_oklch(20%_0.01_60/0.04)]">
      <div className="mb-6 flex flex-col gap-3 border-b border-[var(--color-rule)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-outlier text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
            Homepage Showcase
          </p>
          <h2 className="font-display mt-1 text-3xl font-semibold text-[var(--color-ink)]">
            Featured Hero Photographs
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--color-neutral)]">
            Frames marked featured or uploaded here appear in the opening spread of the main portfolio.
          </p>
        </div>
        <span className="font-outlier inline-flex items-center gap-2 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-2 text-xs text-[var(--color-ink-2)]">
          <RiStarFill size={14} className="text-[var(--color-accent)]" />
          {featuredImages.length} featured frame{featuredImages.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <UploadDropForm
          form={featuredForm}
          busy={busy}
          onFieldChange={onFeaturedFormChange}
          onFileSelect={onFeaturedFileSelect}
          onSubmit={onFeaturedImageCreate}
          submitLabel="Upload Hero Image"
          submitAndSendLabel="Upload & Send to 6 Places"
          headerSlot={
            <div className="mb-4">
              <h3 className="font-display text-2xl font-semibold text-[var(--color-ink)]">
                Add Hero Photograph
              </h3>
              <p className="text-xs text-[var(--color-muted)]">
                Auto-extracts camera EXIF. Can be sent to all 6 channels immediately.
              </p>
            </div>
          }
          destinationSlot={
            <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-surface)] px-3.5 py-2.5 text-xs text-[var(--color-ink-2)]">
              Destination: <span className="font-medium">Homepage Hero Showcase</span>
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          {featuredImages.map((image) => (
            <ImageCard
              key={image.id}
              image={image}
              form={imageEditForms[image.id] || defaultEditForm(image)}
              subcategories={[]}
              busy={busy}
              onChange={onImageEditFormChange}
              onSave={onImageSave}
              onDelete={onImageDelete}
              onSend={onSendImage}
              badge={
                image.heroOnly
                  ? "Hero only"
                  : image.subcategorySlug
                    ? `/${image.categorySlug}/${image.subcategorySlug}`
                    : image.categorySlug
                      ? `/${image.categorySlug}`
                      : "Featured"
              }
              action={
                <button
                  type="button"
                  onClick={() => onImageUnfeature(image)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-full bg-[oklch(15%_0.01_60/0.78)] px-3 py-1.5 text-[11px] font-medium text-[var(--color-paper)] backdrop-blur-xs hover:bg-[oklch(15%_0.01_60/0.92)] disabled:opacity-50"
                >
                  <RiStarFill size={13} />
                  {image.heroOnly ? "Remove hero" : "Unfeature"}
                </button>
              }
            />
          ))}

          {featuredImages.length === 0 ? (
            <div className="col-span-full flex min-h-[260px] items-center justify-center rounded-[20px] border border-dashed border-[var(--color-rule-2)] bg-[var(--color-paper)] p-6 text-center text-sm text-[var(--color-muted)]">
              No featured images yet.
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

export default function AdminSite() {
  const [portfolio, setPortfolio] = useState({ images: [], featuredImages: [] })
  const [distributions, setDistributions] = useState([])
  const [connectionStatus, setConnectionStatus] = useState(null)

  const [activeTab, setActiveTab] = useState("categories")
  const [newCategory, setNewCategory] = useState("")
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [queueLoading, setQueueLoading] = useState(false)
  const [busyKey, setBusyKey] = useState("")

  const [imageForms, setImageForms] = useState({})
  const [featuredForm, setFeaturedForm] = useState(defaultImageForm())
  const [imageEditForms, setImageEditForms] = useState({})
  const [confirmAction, setConfirmAction] = useState(null)
  const [sendTargetImage, setSendTargetImage] = useState(null)

  const categories = portfolio.images || []
  const featuredImages = portfolio.featuredImages || []

  const scheduledCount = distributions.reduce(
    (sum, job) =>
      sum + (job.destinations || []).filter((dest) => dest.status === "scheduled").length,
    0,
  )

  const loadPortfolio = async () => {
    setLoading(true)
    setError("")

    try {
      const response = await fetch("/api/portfolio")
      const data = await parseApiResponse(response)

      setPortfolio(data)
      setImageForms((current) => {
        const next = { ...current }
        for (const category of data.images || []) {
          next[category.id] = next[category.id] || defaultImageForm()
        }
        return next
      })
      setImageEditForms(() => {
        const next = {}
        for (const category of data.images || []) {
          for (const image of category.items || []) {
            next[image.id] = defaultEditForm(image)
          }
        }
        for (const image of data.featuredImages || []) {
          if (!next[image.id]) {
            next[image.id] = defaultEditForm(image)
          }
        }
        return next
      })
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  const loadDistributions = async () => {
    setQueueLoading(true)
    try {
      const response = await fetch("/api/distributions")
      const data = await parseApiResponse(response)
      setDistributions(data.distributions || [])
    } catch {
      // Non-fatal if DB not yet configured
    } finally {
      setQueueLoading(false)
    }
  }

  const loadConnections = async () => {
    try {
      const response = await fetch("/api/connections")
      const data = await parseApiResponse(response)
      setConnectionStatus(data)
    } catch {
      // Non-fatal
    }
  }

  useEffect(() => {
    loadPortfolio()
    loadDistributions()
    loadConnections()
  }, [])

  const updateImageForm = (categoryId, field, value) => {
    setImageForms((current) => ({
      ...current,
      [categoryId]: {
        ...(current[categoryId] || defaultImageForm()),
        [field]: value,
      },
    }))
  }

  const updateFeaturedForm = (field, value) => {
    setFeaturedForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const updateImageEditForm = (imageId, field, value) => {
    setImageEditForms((current) => ({
      ...current,
      [imageId]: {
        ...(current[imageId] || defaultImageForm()),
        [field]: value,
      },
    }))
  }

  const handleCategoryFileSelect = async (categoryId, file) => {
    const prevPreview = imageForms[categoryId]?.previewUrl
    if (prevPreview) {
      URL.revokeObjectURL(prevPreview)
    }

    if (!file) {
      setImageForms((current) => ({
        ...current,
        [categoryId]: {
          ...(current[categoryId] || defaultImageForm()),
          file: null,
          previewUrl: "",
          exif: null,
          camera: "",
          analyzingExif: false,
        },
      }))
      return
    }

    const previewUrl = URL.createObjectURL(file)
    const fallbackTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ")

    setImageForms((current) => ({
      ...current,
      [categoryId]: {
        ...(current[categoryId] || defaultImageForm()),
        file,
        previewUrl,
        title: current[categoryId]?.title || fallbackTitle,
        analyzingExif: true,
      },
    }))

    const metadata = await extractImageMetadata(file)

    setImageForms((current) => {
      const existing = current[categoryId] || defaultImageForm()
      return {
        ...current,
        [categoryId]: {
          ...existing,
          aspectRatio: metadata.aspectRatio || existing.aspectRatio,
          camera: metadata.camera || existing.camera,
          exif: metadata.exif,
          title: metadata.embeddedTitle && !existing.title ? metadata.embeddedTitle : existing.title,
          description: existing.description || metadata.embeddedDescription || "",
          tags:
            existing.tags ||
            (metadata.embeddedTags?.length ? metadata.embeddedTags.join(", ") : ""),
          analyzingExif: false,
        },
      }
    })
  }

  const handleFeaturedFileSelect = async (file) => {
    if (featuredForm.previewUrl) {
      URL.revokeObjectURL(featuredForm.previewUrl)
    }

    if (!file) {
      setFeaturedForm((current) => ({
        ...current,
        file: null,
        previewUrl: "",
        exif: null,
        camera: "",
        analyzingExif: false,
      }))
      return
    }

    const previewUrl = URL.createObjectURL(file)
    const fallbackTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ")

    setFeaturedForm((current) => ({
      ...current,
      file,
      previewUrl,
      title: current.title || fallbackTitle,
      analyzingExif: true,
    }))

    const metadata = await extractImageMetadata(file)

    setFeaturedForm((current) => ({
      ...current,
      aspectRatio: metadata.aspectRatio || current.aspectRatio,
      camera: metadata.camera || current.camera,
      exif: metadata.exif,
      title: metadata.embeddedTitle && !current.title ? metadata.embeddedTitle : current.title,
      description: current.description || metadata.embeddedDescription || "",
      tags:
        current.tags ||
        (metadata.embeddedTags?.length ? metadata.embeddedTags.join(", ") : ""),
      analyzingExif: false,
    }))
  }

  const withBusy = async (key, task) => {
    setBusyKey(key)
    setError("")
    setStatus("")

    try {
      await task()
    } catch (taskError) {
      setError(taskError.message)
    } finally {
      setBusyKey("")
    }
  }

  const uploadImage = async ({
    categoryId,
    categorySlug = "",
    form,
    reset,
    featured,
    heroOnly = false,
    openSendAfter = false,
  }) => {
    if (!form.file) {
      throw new Error("Choose a photograph file first.")
    }
    if (!String(form.title || "").trim()) {
      throw new Error("Enter a photograph title before uploading.")
    }

    const aspectRatio = form.aspectRatio?.trim() || "4/5"

    const signResponse = await fetch("/api/uploads/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId,
        heroOnly,
        fileName: form.file.name,
        contentType: form.file.type,
      }),
    })
    const signData = await parseApiResponse(signResponse)

    const uploadResponse = await fetch(signData.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": form.file.type || "application/octet-stream",
      },
      body: form.file,
    })

    if (!uploadResponse.ok) {
      throw new Error("Upload to S3 failed.")
    }

    const createResponse = await fetch("/api/images", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(categoryId ? { categoryId } : {}),
        title: form.title,
        alt: form.alt,
        description: form.description,
        ...(heroOnly ? {} : { subcategoryId: form.subcategoryId }),
        tags: form.tags,
        aspectRatio,
        featured,
        heroOnly,
        camera: form.camera,
        exif: form.exif,
        src: signData.publicUrl,
        s3Key: signData.key,
      }),
    })
    const createData = await parseApiResponse(createResponse)

    if (form.previewUrl) {
      URL.revokeObjectURL(form.previewUrl)
    }
    reset()
    setStatus(
      `Uploaded ${createData.title}${createData.camera ? ` (${createData.camera})` : ""}.`,
    )
    await loadPortfolio()

    if (openSendAfter) {
      setSendTargetImage({
        ...createData,
        categorySlug,
      })
    }
  }

  const createCategory = async (event) => {
    event.preventDefault()

    await withBusy("create-category", async () => {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: newCategory }),
      })
      const data = await parseApiResponse(response)

      setNewCategory("")
      setStatus(`Created category ${data.category}.`)
      await loadPortfolio()
    })
  }

  const saveCategory = async (
    categoryId,
    { categoryName, categoryDescription, subcategories, iconSrc, iconS3Key, iconFile, existingIconS3Key },
  ) => {
    await withBusy(`rename-${categoryId}`, async () => {
      let nextIconSrc = iconSrc || ""
      let nextIconS3Key = iconS3Key || ""

      if (iconFile) {
        const signResponse = await fetch("/api/uploads/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categoryId,
            assetType: "category-icon",
            fileName: iconFile.name,
            contentType: iconFile.type,
          }),
        })
        const signData = await parseApiResponse(signResponse)

        const uploadResponse = await fetch(signData.uploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": iconFile.type || "application/octet-stream",
          },
          body: iconFile,
        })

        if (!uploadResponse.ok) {
          throw new Error("Upload to S3 failed.")
        }

        nextIconSrc = signData.publicUrl
        nextIconS3Key = signData.key
      }

      const response = await fetch(`/api/categories/${categoryId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: categoryName,
          description: categoryDescription,
          subcategories,
          iconSrc: nextIconSrc,
          iconS3Key: nextIconS3Key,
          existingIconS3Key,
        }),
      })
      const data = await parseApiResponse(response)

      setStatus(`Updated ${data.category}.`)
      await loadPortfolio()
    })
  }

  const requestCategoryDelete = (categoryId, categoryName) => {
    setConfirmAction({
      key: `delete-category-${categoryId}`,
      title: `Delete ${categoryName}?`,
      message: "This will remove the category, its subcategories, and all images inside it.",
      run: async () => {
        await withBusy(`delete-category-${categoryId}`, async () => {
          const response = await fetch(`/api/categories/${categoryId}`, {
            method: "DELETE",
          })
          await parseApiResponse(response)

          setStatus(`Deleted ${categoryName}.`)
          setConfirmAction(null)
          await loadPortfolio()
        })
      },
    })
  }

  const createImage = async (event, categoryId, openSendAfter = false) => {
    event.preventDefault()

    await withBusy(`upload-${categoryId}`, async () => {
      const form = imageForms[categoryId] || defaultImageForm()
      const categoryObj = categories.find((cat) => cat.id === categoryId)

      await uploadImage({
        categoryId,
        categorySlug: categoryObj?.slug || "",
        form,
        featured: false,
        openSendAfter,
        reset: () => {
          setImageForms((current) => ({
            ...current,
            [categoryId]: defaultImageForm(),
          }))
        },
      })
    })
  }

  const createFeaturedImage = async (event, openSendAfter = false) => {
    event.preventDefault()

    await withBusy("upload-featured", async () => {
      await uploadImage({
        categoryId: null,
        form: featuredForm,
        featured: true,
        heroOnly: true,
        openSendAfter,
        reset: () => {
          setFeaturedForm(defaultImageForm())
        },
      })
    })
  }

  const saveImage = async (imageId) => {
    await withBusy(`save-image-${imageId}`, async () => {
      const form = imageEditForms[imageId]
      const response = await fetch(`/api/images/${imageId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const image = await parseApiResponse(response)

      setStatus(`Updated ${image.title}.`)
      await loadPortfolio()
    })
  }

  const removeFeatured = async (image) => {
    if (image.heroOnly) {
      await withBusy(`delete-image-${image.id}`, async () => {
        const response = await fetch(`/api/images/${image.id}`, {
          method: "DELETE",
        })
        await parseApiResponse(response)

        setStatus("Featured image removed.")
        await loadPortfolio()
      })
      return
    }

    const form = imageEditForms[image.id] || defaultEditForm(image)

    await withBusy(`feature-image-${image.id}`, async () => {
      const response = await fetch(`/api/images/${image.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          featured: false,
        }),
      })
      const updated = await parseApiResponse(response)

      setStatus(`Removed featured from ${updated.title}.`)
      await loadPortfolio()
    })
  }

  const requestImageDelete = (imageId) => {
    setConfirmAction({
      key: `delete-image-${imageId}`,
      title: "Delete this photograph?",
      message: "This will remove the image record and delete the S3 object.",
      run: async () => {
        await withBusy(`delete-image-${imageId}`, async () => {
          const response = await fetch(`/api/images/${imageId}`, {
            method: "DELETE",
          })
          await parseApiResponse(response)

          setStatus("Photograph deleted.")
          setConfirmAction(null)
          await loadPortfolio()
        })
      },
    })
  }

  const handleProcessDueQueue = async () => {
    await withBusy("process-queue", async () => {
      const response = await fetch("/api/distributions/process", { method: "POST" })
      const data = await parseApiResponse(response)
      setDistributions(data.distributions || [])
      setStatus(`Processed ${data.processedCount || 0} scheduled destination(s).`)
      await loadPortfolio()
    })
  }

  const handleChannelAction = async (jobId, channel, action, extra = {}) => {
    await withBusy(`channel-${jobId}-${channel}`, async () => {
      const response = await fetch(`/api/distributions/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, action, ...extra }),
      })
      await parseApiResponse(response)
      setStatus(`Updated ${channel} dispatch.`)
      await Promise.all([loadDistributions(), loadPortfolio()])
    })
  }

  const handleDeleteJob = async (jobId) => {
    await withBusy(`delete-job-${jobId}`, async () => {
      const response = await fetch(`/api/distributions/${jobId}`, { method: "DELETE" })
      await parseApiResponse(response)
      setStatus("Distribution record removed.")
      await loadDistributions()
    })
  }

  const handleSaveConnections = async (payload) => {
    await withBusy("save-connections", async () => {
      const response = await fetch("/api/connections", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await parseApiResponse(response)
      setConnectionStatus(data)
      setStatus("Channel connection settings saved.")
    })
  }

  const closeConfirmModal = () => {
    if (!busyKey.startsWith("delete-")) {
      setConfirmAction(null)
    }
  }

  return (
    <>
      <Head>
        <title>Studio Admin — Arman Gaboyan</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="min-h-screen bg-[var(--color-paper)] px-4 py-7 text-[var(--color-ink)] sm:px-8 lg:px-12">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* Masthead */}
          <header className="flex flex-col gap-5 rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 shadow-[0_8px_30px_oklch(20%_0.01_60/0.04)] lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-outlier text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
                Arman Gaboyan · Studio Control Room
              </p>
              <h1 className="font-display mt-2 text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-tight text-[var(--color-ink)]">
                Catalog, Camera EXIF &amp; 6-Place Publishing
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-neutral)]">
                Upload photographs to S3 with automatic camera detection, then send or schedule
                across your Main Website, Pinterest, Facebook, Instagram, Shutterstock, and Adobe Stock.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3 lg:flex-nowrap">
              <div className="font-outlier whitespace-nowrap rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-2.5 text-xs text-[var(--color-ink-2)]">
                {categories.length} series ·{" "}
                {categories.reduce((sum, cat) => sum + (cat.items?.length || 0), 0)} frames ·{" "}
                {scheduledCount} scheduled
              </div>
              <button
                type="button"
                onClick={() => {
                  loadPortfolio()
                  loadDistributions()
                  loadConnections()
                }}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
              >
                <RiRefreshLine size={15} />
                Refresh
              </button>
            </div>
          </header>

          {/* Navigation Tabs & Quick Add Category */}
          <div className="flex flex-col gap-4 rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("categories")}
                className={`min-h-[42px] rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  activeTab === "categories"
                    ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                    : "border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                }`}
              >
                Series &amp; Uploads
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("featured")}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  activeTab === "featured"
                    ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                    : "border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                }`}
              >
                <RiStarFill size={14} />
                Featured Hero
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("queue")}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  activeTab === "queue"
                    ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                    : "border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                }`}
              >
                <RiCalendarScheduleLine size={15} />
                <span>Send &amp; Schedule Queue</span>
                {scheduledCount > 0 ? (
                  <span className="font-outlier rounded-full bg-[var(--color-accent)] px-2 py-0.5 text-[11px] text-[var(--color-accent-ink)]">
                    {scheduledCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("connections")}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  activeTab === "connections"
                    ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                    : "border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-ink)]"
                }`}
              >
                <RiLinkM size={15} />
                Connections
              </button>
            </nav>

            {activeTab === "categories" ? (
              <form onSubmit={createCategory} className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                  placeholder="New series name"
                  className="min-h-[42px] rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] px-4 text-sm text-[var(--color-ink)]"
                />
                <button
                  type="submit"
                  disabled={busyKey === "create-category"}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[var(--color-ink)] px-5 py-2 text-sm font-medium text-[var(--color-paper)] hover:bg-[var(--color-accent)] disabled:opacity-50"
                >
                  {busyKey === "create-category" ? (
                    <RiLoader4Line className="animate-spin" size={15} />
                  ) : (
                    <RiAddLine size={15} />
                  )}
                  Add Series
                </button>
              </form>
            ) : null}
          </div>

          {status ? (
            <div className="rounded-2xl border border-[oklch(75%_0.09_145)] bg-[oklch(94%_0.03_145)] px-4 py-3 text-sm text-[oklch(32%_0.10_145)]">
              {status}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-2xl border border-[oklch(72%_0.13_25)] bg-[oklch(95%_0.03_25)] px-4 py-3 text-sm text-[oklch(42%_0.16_25)]">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="flex min-h-[280px] items-center justify-center rounded-[24px] border border-[var(--color-rule)] bg-[var(--color-surface)] text-sm text-[var(--color-muted)]">
              <RiLoader4Line className="mr-2 animate-spin" size={18} />
              Loading studio portfolio…
            </div>
          ) : activeTab === "queue" ? (
            <DistributionQueue
              distributions={distributions}
              loading={queueLoading}
              onRefresh={loadDistributions}
              onProcessDue={handleProcessDueQueue}
              onChannelAction={handleChannelAction}
              onDeleteJob={handleDeleteJob}
              busyKey={busyKey}
            />
          ) : activeTab === "connections" ? (
            <ConnectionsPanel
              connectionStatus={connectionStatus}
              onSave={handleSaveConnections}
              busy={busyKey === "save-connections"}
            />
          ) : activeTab === "featured" ? (
            <FeaturedEditor
              featuredImages={featuredImages}
              featuredForm={featuredForm}
              imageEditForms={imageEditForms}
              onFeaturedFormChange={updateFeaturedForm}
              onFeaturedFileSelect={handleFeaturedFileSelect}
              onFeaturedImageCreate={createFeaturedImage}
              onImageEditFormChange={updateImageEditForm}
              onImageSave={saveImage}
              onImageUnfeature={removeFeatured}
              onImageDelete={requestImageDelete}
              onSendImage={(img) => setSendTargetImage(img)}
              busy={
                busyKey === "upload-featured" ||
                busyKey.startsWith("feature-image-") ||
                busyKey.startsWith("save-image-") ||
                busyKey.startsWith("delete-image-")
              }
            />
          ) : (
            <div className="space-y-6">
              {categories.map((category) => (
                <CategoryEditor
                  key={category.id}
                  category={category}
                  imageForm={imageForms[category.id] || defaultImageForm()}
                  imageEditForms={imageEditForms}
                  onImageFormChange={updateImageForm}
                  onFileSelect={handleCategoryFileSelect}
                  onImageEditFormChange={updateImageEditForm}
                  onCategorySave={saveCategory}
                  onCategoryDelete={requestCategoryDelete}
                  onImageCreate={createImage}
                  onImageSave={saveImage}
                  onImageDelete={requestImageDelete}
                  onSendImage={(img) =>
                    setSendTargetImage({
                      ...img,
                      categoryId: img.categoryId || category.id,
                      categorySlug: category.slug,
                    })
                  }
                  busy={
                    busyKey.startsWith("upload-") ||
                    busyKey.includes(category.id) ||
                    category.items.some((image) => busyKey.includes(image.id))
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <SendStudioModal
        image={sendTargetImage}
        categories={categories}
        connectionStatus={connectionStatus}
        onClose={() => setSendTargetImage(null)}
        onDispatched={async () => {
          await Promise.all([loadDistributions(), loadPortfolio()])
        }}
      />

      <ConfirmModal
        action={confirmAction}
        busy={confirmAction ? busyKey === confirmAction.key : false}
        onCancel={closeConfirmModal}
        onConfirm={() => confirmAction?.run()}
      />
    </>
  )
}
