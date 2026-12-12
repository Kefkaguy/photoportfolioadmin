import { ObjectId } from "mongodb"

import { getDb, isMongoConfigured } from "@/lib/mongodb"
import { slugify } from "@/lib/strings"

function normalizeAspectRatio(value, exif) {
  if (value && value !== "auto") {
    return String(value)
  }
  if (exif?.width && exif?.height) {
    return `${exif.width}/${exif.height}`
  }
  return "4/5"
}

function normalizeTags(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((tag) => String(tag || "").trim().replace(/^#+/, "")).filter(Boolean))]
  }

  return [...new Set(
    String(value || "")
      .split(",")
      .map((tag) => tag.trim().replace(/^#+/, ""))
      .filter(Boolean),
  )]
}

function normalizeSubcategories(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seen = new Set()
  const normalized = []

  for (const item of value) {
    const name = String(item?.name || item?.category || "").trim()
    if (!name) {
      continue
    }

    const slug = slugify(item?.slug || name)
    if (!slug || seen.has(slug)) {
      continue
    }

    seen.add(slug)
    normalized.push({
      id: String(item?.id || new ObjectId()),
      name,
      slug,
    })
  }

  return normalized
}

async function requireDb() {
  if (!isMongoConfigured()) {
    throw new Error("MongoDB is not configured")
  }

  return getDb()
}

function normalizeExif(exif) {
  if (!exif || typeof exif !== "object") {
    return null
  }

  const normalized = {
    cameraMake: String(exif.cameraMake || "").trim(),
    cameraModel: String(exif.cameraModel || "").trim(),
    cameraDisplay: String(exif.cameraDisplay || "").trim(),
    lens: String(exif.lens || "").trim(),
    focalLength: String(exif.focalLength || "").trim(),
    aperture: String(exif.aperture || "").trim(),
    shutterSpeed: String(exif.shutterSpeed || "").trim(),
    iso: exif.iso ? String(exif.iso).trim() : "",
    takenAt: exif.takenAt ? String(exif.takenAt).trim() : "",
    width: Number.isFinite(Number(exif.width)) ? Number(exif.width) : null,
    height: Number.isFinite(Number(exif.height)) ? Number(exif.height) : null,
  }

  const hasData = Object.values(normalized).some((value) => Boolean(value))
  return hasData ? normalized : null
}

function normalizePublishStatus(status) {
  if (status === "scheduled" || status === "draft") {
    return status
  }
  return "published"
}

function serializeImage(image, categoryId = null) {
  const exif = normalizeExif(image.exif)
  return {
    id: image._id.toString(),
    categoryId,
    title: image.title,
    alt: image.alt,
    description: image.description || "",
    src: image.src,
    s3Key: image.s3Key || "",
    aspectRatio: normalizeAspectRatio(image.aspectRatio),
    featured: Boolean(image.featured),
    heroOnly: Boolean(image.heroOnly),
    subcategoryId: image.subcategoryId || "",
    tags: normalizeTags(image.tags),
    camera: String(image.camera || exif?.cameraDisplay || "").trim(),
    exif,
    status: normalizePublishStatus(image.status),
    publishAt: image.publishAt ? new Date(image.publishAt).toISOString() : null,
  }
}

function serializeCategory(category, imagesByCategoryId) {
  const categoryId = category._id.toString()
  const subcategories = normalizeSubcategories(category.subcategories)
  return {
    id: categoryId,
    category: category.category,
    description: category.description || "",
    slug: category.slug,
    folder: category.folder || category.slug,
    iconSrc: category.iconSrc || "",
    iconS3Key: category.iconS3Key || "",
    order: category.order || 0,
    subcategories,
    items: (imagesByCategoryId.get(categoryId) || []).map((image) => serializeImage(image, categoryId)),
  }
}

function ensureObjectId(value, label) {
  if (!ObjectId.isValid(value)) {
    throw new Error(`Invalid ${label}`)
  }

  return new ObjectId(value)
}

export async function getPortfolioData() {
  const db = await requireDb()
  const [categories, images] = await Promise.all([
    db.collection("categories").find({}).sort({ order: 1, createdAt: 1 }).toArray(),
    db.collection("images").find({}).sort({ createdAt: -1 }).toArray(),
  ])

  const categoriesById = new Map(categories.map((category) => [category._id.toString(), category]))
  const imagesByCategoryId = new Map()
  const featuredImages = []

  for (const image of images) {
    const hasCategoryId = image.categoryId instanceof ObjectId
    const categoryId = hasCategoryId ? image.categoryId.toString() : null
    const category = categoryId ? categoriesById.get(categoryId) : null

    if (image.heroOnly) {
      if (image.featured) {
        featuredImages.push({
          ...serializeImage(image, null),
          categoryName: "",
          categorySlug: "",
          subcategoryName: "",
          subcategorySlug: "",
        })
      }
      continue
    }

    if (!categoryId || !category) {
      continue
    }

    if (!imagesByCategoryId.has(categoryId)) {
      imagesByCategoryId.set(categoryId, [])
    }
    imagesByCategoryId.get(categoryId).push(image)

    if (image.featured) {
      const subcategory =
        normalizeSubcategories(category.subcategories).find((item) => item.id === (image.subcategoryId || "")) ||
        null

      featuredImages.push({
        ...serializeImage(image, categoryId),
        categoryName: category.category,
        categorySlug: category.slug,
        subcategoryName: subcategory?.name || "",
        subcategorySlug: subcategory?.slug || "",
      })
    }
  }

  return {
    images: categories.map((category) => serializeCategory(category, imagesByCategoryId)),
    featuredImages,
  }
}

export async function createCategory({ category, description = "", subcategories = [], iconSrc = "", iconS3Key = "" }) {
  const name = String(category || "").trim()
  const normalizedDescription = String(description || "").trim()
  if (!name) {
    throw new Error("Category name is required")
  }

  const db = await requireDb()
  const slug = slugify(name)
  const existing = await db.collection("categories").findOne({ slug })
  if (existing) {
    throw new Error("Category already exists")
  }

  const [lastCategory] = await db
    .collection("categories")
    .find({})
    .sort({ order: -1 })
    .limit(1)
    .toArray()

  const timestamp = new Date()
  const document = {
    category: name,
    description: normalizedDescription,
    slug,
    folder: slug,
    iconSrc: String(iconSrc || "").trim(),
    iconS3Key: String(iconS3Key || "").trim(),
    order: typeof lastCategory?.order === "number" ? lastCategory.order + 1 : 0,
    subcategories: normalizeSubcategories(subcategories),
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  const result = await db.collection("categories").insertOne(document)

  return {
    id: result.insertedId.toString(),
    category: name,
    description: normalizedDescription,
    slug,
    folder: slug,
    iconSrc: document.iconSrc,
    iconS3Key: document.iconS3Key,
    subcategories: document.subcategories,
    items: [],
  }
}

export async function updateCategory(id, { category, description = "", subcategories = [], iconSrc, iconS3Key }) {
  const name = String(category || "").trim()
  const normalizedDescription = String(description || "").trim()
  if (!name) {
    throw new Error("Category name is required")
  }

  const db = await requireDb()
  const objectId = ensureObjectId(id, "category id")
  const existing = await db.collection("categories").findOne({
    slug: slugify(name),
    _id: { $ne: objectId },
  })

  if (existing) {
    throw new Error("Category already exists")
  }

  const current = await db.collection("categories").findOne({ _id: objectId })
  if (!current) {
    throw new Error("Category not found")
  }

  await db.collection("categories").updateOne(
    { _id: objectId },
    {
      $set: {
        category: name,
        description: normalizedDescription,
        slug: slugify(name),
        iconSrc: typeof iconSrc === "string" ? iconSrc.trim() : current.iconSrc || "",
        iconS3Key: typeof iconS3Key === "string" ? iconS3Key.trim() : current.iconS3Key || "",
        subcategories: normalizeSubcategories(subcategories),
        updatedAt: new Date(),
      },
    },
  )

  return {
    id,
    category: name,
    description: normalizedDescription,
    slug: slugify(name),
    folder: current.folder,
    iconSrc: typeof iconSrc === "string" ? iconSrc.trim() : current.iconSrc || "",
    iconS3Key: typeof iconS3Key === "string" ? iconS3Key.trim() : current.iconS3Key || "",
    subcategories: normalizeSubcategories(subcategories),
  }
}

export async function deleteCategory(id) {
  const db = await requireDb()
  const objectId = ensureObjectId(id, "category id")
  const category = await db.collection("categories").findOne({ _id: objectId })
  const images = await db
    .collection("images")
    .find({ categoryId: objectId })
    .project({ s3Key: 1 })
    .toArray()

  const categoryResult = await db.collection("categories").deleteOne({ _id: objectId })
  if (!categoryResult.deletedCount) {
    throw new Error("Category not found")
  }

  await db.collection("images").deleteMany({ categoryId: objectId })

  return {
    deleted: true,
    iconKey: category?.iconS3Key || "",
    imageKeys: images.map((image) => image.s3Key).filter(Boolean),
  }
}

export async function addImage(input) {
  const db = await requireDb()
  const isHeroOnly = Boolean(input.heroOnly)

  let category = null
  let categoryId = null

  if (!isHeroOnly) {
    categoryId = ensureObjectId(input.categoryId, "category id")
    category = await db.collection("categories").findOne({ _id: categoryId })

    if (!category) {
      throw new Error("Category not found")
    }
  }

  const title = String(input.title || "").trim()
  const src = String(input.src || "").trim()
  if (!title || !src) {
    throw new Error("Title and image URL are required")
  }

  const subcategoryId = isHeroOnly ? "" : String(input.subcategoryId || "").trim()
  if (
    subcategoryId &&
    !normalizeSubcategories(category?.subcategories).some((item) => item.id === subcategoryId)
  ) {
    throw new Error("Selected subcategory does not exist")
  }

  const timestamp = new Date()
  const exif = normalizeExif(input.exif)
  const camera = String(input.camera || exif?.cameraDisplay || "").trim()
  const status = normalizePublishStatus(input.status)
  const publishAt =
    status === "scheduled" && input.publishAt ? new Date(input.publishAt) : null

  const document = {
    ...(categoryId ? { categoryId } : {}),
    title,
    alt: String(input.alt || title).trim(),
    description: String(input.description || "").trim(),
    src,
    s3Key: String(input.s3Key || "").trim(),
    aspectRatio: normalizeAspectRatio(input.aspectRatio, exif),
    featured: Boolean(input.featured),
    heroOnly: isHeroOnly,
    subcategoryId,
    tags: normalizeTags(input.tags),
    camera,
    exif,
    status,
    publishAt: publishAt && !Number.isNaN(publishAt.getTime()) ? publishAt : null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  const result = await db.collection("images").insertOne(document)

  return {
    id: result.insertedId.toString(),
    ...document,
    categoryId: categoryId ? categoryId.toString() : null,
  }
}

export async function updateImage(id, input) {
  const db = await requireDb()
  const objectId = ensureObjectId(id, "image id")
  const existing = await db.collection("images").findOne({ _id: objectId })

  if (!existing) {
    throw new Error("Image not found")
  }

  const nextTitle = String(input.title ?? existing.title).trim()
  const nextSrc = String(input.src ?? existing.src).trim()
  if (!nextTitle || !nextSrc) {
    throw new Error("Title and image URL are required")
  }

  const isHeroOnly = typeof input.heroOnly === "boolean" ? input.heroOnly : Boolean(existing.heroOnly)
  let nextCategoryId = existing.categoryId || null
  let nextSubcategoryId = ""

  if (!isHeroOnly) {
    const targetCategoryId = input.categoryId
      ? ensureObjectId(input.categoryId, "category id")
      : existing.categoryId
    const category = await db.collection("categories").findOne({ _id: targetCategoryId })
    if (!category) {
      throw new Error("Category not found")
    }
    nextCategoryId = targetCategoryId

    const candidateSubcategoryId = String(input.subcategoryId ?? existing.subcategoryId ?? "").trim()
    if (candidateSubcategoryId) {
      const validSub = normalizeSubcategories(category.subcategories).some(
        (item) => item.id === candidateSubcategoryId,
      )
      if (!validSub && input.categoryId && String(input.categoryId) !== existing.categoryId?.toString()) {
        nextSubcategoryId = ""
      } else if (!validSub) {
        throw new Error("Selected subcategory does not exist")
      } else {
        nextSubcategoryId = candidateSubcategoryId
      }
    }
  }

  const nextExif = input.exif !== undefined ? normalizeExif(input.exif) : normalizeExif(existing.exif)
  const nextCamera =
    input.camera !== undefined
      ? String(input.camera || nextExif?.cameraDisplay || "").trim()
      : String(existing.camera || nextExif?.cameraDisplay || "").trim()
  const nextStatus =
    input.status !== undefined
      ? normalizePublishStatus(input.status)
      : normalizePublishStatus(existing.status)
  let nextPublishAt = existing.publishAt || null
  if (input.publishAt !== undefined) {
    nextPublishAt = input.publishAt ? new Date(input.publishAt) : null
  }
  if (nextStatus === "published") {
    nextPublishAt = null
  }

  const updates = {
    ...(nextCategoryId ? { categoryId: nextCategoryId } : {}),
    title: nextTitle,
    alt: String(input.alt ?? existing.alt ?? nextTitle).trim(),
    description: String(input.description ?? existing.description ?? "").trim(),
    src: nextSrc,
    s3Key: String(input.s3Key ?? existing.s3Key ?? "").trim(),
    aspectRatio: normalizeAspectRatio(input.aspectRatio ?? existing.aspectRatio),
    featured:
      typeof input.featured === "boolean" ? input.featured : Boolean(existing.featured),
    heroOnly: isHeroOnly,
    subcategoryId: nextSubcategoryId,
    tags: normalizeTags(input.tags ?? existing.tags),
    camera: nextCamera,
    exif: nextExif,
    status: nextStatus,
    publishAt:
      nextPublishAt && !Number.isNaN(new Date(nextPublishAt).getTime())
        ? new Date(nextPublishAt)
        : null,
    updatedAt: new Date(),
  }

  await db.collection("images").updateOne(
    { _id: objectId },
    {
      $set: updates,
    },
  )

  return {
    id,
    ...updates,
    categoryId: nextCategoryId ? nextCategoryId.toString() : null,
    publishAt: updates.publishAt ? updates.publishAt.toISOString() : null,
  }
}

export async function getImageById(id) {
  const db = await requireDb()
  const objectId = ensureObjectId(id, "image id")
  const image = await db.collection("images").findOne({ _id: objectId })
  if (!image) {
    return null
  }
  return serializeImage(image, image.categoryId ? image.categoryId.toString() : null)
}

export async function deleteImage(id) {
  const db = await requireDb()
  const objectId = ensureObjectId(id, "image id")
  const image = await db.collection("images").findOne({ _id: objectId })

  if (!image) {
    throw new Error("Image not found")
  }

  await db.collection("images").deleteOne({ _id: objectId })

  return {
    deleted: true,
    s3Key: image.s3Key || "",
  }
}
