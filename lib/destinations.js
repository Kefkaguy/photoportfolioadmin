export const DESTINATIONS = [
  {
    id: "main-website",
    name: "Main Website",
    shortName: "Main Site",
    kind: "portfolio",
    portalUrl: "/",
    description: "Publish or schedule directly onto the Arman Gaboyan portfolio.",
    supportsDirectApi: true,
    accentLabel: "Direct MongoDB + S3",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    shortName: "Pinterest",
    kind: "social",
    portalUrl: "https://www.pinterest.com/pin-creation-tool/",
    description: "Create a Pin with board targeting, backlink URL, and pin description.",
    supportsDirectApi: true,
    accentLabel: "Pinterest API v5",
  },
  {
    id: "facebook",
    name: "Facebook",
    shortName: "Facebook",
    kind: "social",
    portalUrl: "https://business.facebook.com/latest/composer",
    description: "Post or natively schedule a Page photo with caption and hashtags.",
    supportsDirectApi: true,
    accentLabel: "Meta Graph API",
  },
  {
    id: "instagram",
    name: "Instagram",
    shortName: "Instagram",
    kind: "social",
    portalUrl: "https://business.facebook.com/latest/composer",
    description: "Publish feed photography via Instagram Graph container flow.",
    supportsDirectApi: true,
    accentLabel: "Instagram Graph API",
  },
  {
    id: "shutterstock",
    name: "Shutterstock",
    shortName: "Shutterstock",
    kind: "stock",
    portalUrl: "https://submit.shutterstock.com/",
    description: "Stock licensing submission with commercial title, category, and up to 50 keywords.",
    supportsDirectApi: true,
    accentLabel: "API / Webhook / CSV Pack",
  },
  {
    id: "adobe-stock",
    name: "Adobe Stock",
    shortName: "Adobe Stock",
    kind: "stock",
    portalUrl: "https://contributor.stock.adobe.com/",
    description: "Adobe Stock contributor metadata with 200-char title, 49 keywords, and CSV export.",
    supportsDirectApi: true,
    accentLabel: "Webhook / SFTP CSV Pack",
  },
]

export const DESTINATION_MAP = Object.fromEntries(DESTINATIONS.map((item) => [item.id, item]))

export function normalizeTagArray(tags) {
  if (Array.isArray(tags)) {
    return [...new Set(tags.map((tag) => String(tag || "").trim().replace(/^#+/, "")).filter(Boolean))]
  }
  return [
    ...new Set(
      String(tags || "")
        .split(/[,#\n]/)
        .map((tag) => tag.trim().replace(/^#+/, ""))
        .filter(Boolean),
    ),
  ]
}

export function formatHashtags(tags) {
  return normalizeTagArray(tags)
    .map((tag) => `#${tag.replace(/\s+/g, "")}`)
    .join(" ")
}

export function buildCameraTags(image) {
  const tags = []
  const camera = String(image?.camera || image?.exif?.cameraDisplay || "").trim()
  if (camera) {
    tags.push(camera)
  }
  if (image?.exif?.cameraMake) {
    tags.push(image.exif.cameraMake)
  }
  if (image?.exif?.lens) {
    tags.push(image.exif.lens)
  }
  return [...new Set(tags.filter(Boolean))]
}

export function buildDefaultChannelConfig(image, { publicSiteBaseUrl = "", defaults = {} } = {}) {
  const baseTags = normalizeTagArray(image?.tags || [])
  const cameraNote = image?.camera
    ? `Shot on ${image.camera}${image.exif?.lens ? ` · ${image.exif.lens}` : ""}`
    : ""
  const baseDescription = String(image?.description || "").trim()
  const socialCaption = [baseDescription, cameraNote].filter(Boolean).join("\n\n")
  const hashtags = formatHashtags(baseTags)
  const keywords = baseTags.join(", ")
  const categorySlug = image?.categorySlug || ""
  const defaultLink = publicSiteBaseUrl
    ? `${publicSiteBaseUrl.replace(/\/$/, "")}/${categorySlug}`
    : ""

  return {
    "main-website": {
      enabled: true,
      title: image?.title || "",
      description: baseDescription,
      alt: image?.alt || image?.title || "",
      tags: baseTags.join(", "),
      categoryId: image?.categoryId || "",
      subcategoryId: image?.subcategoryId || "",
      featured: Boolean(image?.featured),
    },
    pinterest: {
      enabled: true,
      title: image?.title || "",
      description: [socialCaption, hashtags].filter(Boolean).join("\n"),
      hashtags,
      boardId: defaults?.pinterestBoardId || "",
      linkUrl: defaultLink,
      alt: image?.alt || image?.title || "",
    },
    facebook: {
      enabled: true,
      title: image?.title || "",
      description: [image?.title, socialCaption, hashtags].filter(Boolean).join("\n\n"),
      hashtags,
      location: "Glendale, California",
    },
    instagram: {
      enabled: true,
      title: image?.title || "",
      description: [image?.title, socialCaption, hashtags].filter(Boolean).join("\n\n"),
      hashtags,
      alt: image?.alt || image?.title || "",
      location: "Glendale, California",
    },
    shutterstock: {
      enabled: true,
      title: image?.title || "",
      description: baseDescription || image?.title || "",
      keywords,
      category: "People",
      licenseType: "commercial",
      matureContent: false,
    },
    "adobe-stock": {
      enabled: true,
      title: (image?.title || "").slice(0, 200),
      description: baseDescription || image?.title || "",
      keywords,
      category: "People",
      modelRelease: false,
    },
  }
}
