import { getDb } from "@/lib/mongodb"
import { DESTINATION_MAP, formatHashtags, normalizeTagArray } from "@/lib/destinations"
import { updateImage } from "@/lib/portfolio"

function maskSecret(value) {
  const str = String(value || "").trim()
  if (!str) {
    return ""
  }
  if (str.length <= 6) {
    return "••••••"
  }
  return `••••••${str.slice(-4)}`
}

export async function getStoredChannelSettings() {
  const db = await getDb()
  const doc = await db.collection("channel_settings").findOne({ _id: "default" })
  return doc || {}
}

export async function saveChannelSettings(input = {}) {
  const db = await getDb()
  const existing = (await db.collection("channel_settings").findOne({ _id: "default" })) || {}

  const next = {
    publicSiteBaseUrl:
      typeof input.publicSiteBaseUrl === "string"
        ? input.publicSiteBaseUrl.trim().replace(/\/$/, "")
        : existing.publicSiteBaseUrl || "",
    pinterestBoardId:
      typeof input.pinterestBoardId === "string"
        ? input.pinterestBoardId.trim()
        : existing.pinterestBoardId || "",
    pinterestAccessToken:
      typeof input.pinterestAccessToken === "string" && input.pinterestAccessToken.trim()
        ? input.pinterestAccessToken.trim()
        : existing.pinterestAccessToken || "",
    metaPageId:
      typeof input.metaPageId === "string"
        ? input.metaPageId.trim()
        : existing.metaPageId || "",
    metaIgUserId:
      typeof input.metaIgUserId === "string"
        ? input.metaIgUserId.trim()
        : existing.metaIgUserId || "",
    metaAccessToken:
      typeof input.metaAccessToken === "string" && input.metaAccessToken.trim()
        ? input.metaAccessToken.trim()
        : existing.metaAccessToken || "",
    shutterstockWebhookUrl:
      typeof input.shutterstockWebhookUrl === "string"
        ? input.shutterstockWebhookUrl.trim()
        : existing.shutterstockWebhookUrl || "",
    shutterstockApiToken:
      typeof input.shutterstockApiToken === "string" && input.shutterstockApiToken.trim()
        ? input.shutterstockApiToken.trim()
        : existing.shutterstockApiToken || "",
    adobeStockWebhookUrl:
      typeof input.adobeStockWebhookUrl === "string"
        ? input.adobeStockWebhookUrl.trim()
        : existing.adobeStockWebhookUrl || "",
    updatedAt: new Date(),
  }

  await db
    .collection("channel_settings")
    .updateOne({ _id: "default" }, { $set: next }, { upsert: true })

  return getChannelConnectionStatus()
}

export async function resolveRuntimeCredentials() {
  const stored = await getStoredChannelSettings().catch(() => ({}))

  return {
    publicSiteBaseUrl: process.env.PUBLIC_SITE_URL || stored.publicSiteBaseUrl || "",
    pinterestAccessToken: process.env.PINTEREST_ACCESS_TOKEN || stored.pinterestAccessToken || "",
    pinterestBoardId: process.env.PINTEREST_BOARD_ID || stored.pinterestBoardId || "",
    pinterestSandbox: process.env.PINTEREST_SANDBOX === "true",
    metaAccessToken:
      process.env.META_PAGE_ACCESS_TOKEN ||
      process.env.FACEBOOK_ACCESS_TOKEN ||
      stored.metaAccessToken ||
      "",
    metaPageId: process.env.META_PAGE_ID || process.env.FACEBOOK_PAGE_ID || stored.metaPageId || "",
    metaIgUserId:
      process.env.META_IG_USER_ID || process.env.INSTAGRAM_IG_USER_ID || stored.metaIgUserId || "",
    shutterstockApiToken:
      process.env.SHUTTERSTOCK_API_TOKEN || stored.shutterstockApiToken || "",
    shutterstockWebhookUrl:
      process.env.SHUTTERSTOCK_WEBHOOK_URL || stored.shutterstockWebhookUrl || "",
    adobeStockWebhookUrl:
      process.env.ADOBE_STOCK_WEBHOOK_URL || stored.adobeStockWebhookUrl || "",
    stored,
  }
}

export async function getChannelConnectionStatus() {
  const creds = await resolveRuntimeCredentials()

  return {
    publicSiteBaseUrl: creds.publicSiteBaseUrl,
    defaults: {
      pinterestBoardId: creds.pinterestBoardId,
      metaPageId: creds.metaPageId,
      metaIgUserId: creds.metaIgUserId,
      shutterstockWebhookUrl: creds.shutterstockWebhookUrl,
      adobeStockWebhookUrl: creds.adobeStockWebhookUrl,
    },
    channels: {
      "main-website": {
        id: "main-website",
        name: DESTINATION_MAP["main-website"].name,
        connected: true,
        mode: "Direct MongoDB + S3",
        detail: "Publishes and schedules directly on the live portfolio site.",
      },
      pinterest: {
        id: "pinterest",
        name: DESTINATION_MAP.pinterest.name,
        connected: Boolean(creds.pinterestAccessToken && creds.pinterestBoardId),
        hasToken: Boolean(creds.pinterestAccessToken),
        tokenHint: maskSecret(creds.pinterestAccessToken),
        boardId: creds.pinterestBoardId,
        mode:
          creds.pinterestAccessToken && creds.pinterestBoardId
            ? "Pinterest API v5"
            : "Ready Pack (add token + Board ID for auto-pin)",
        detail:
          creds.pinterestAccessToken && creds.pinterestBoardId
            ? `Connected to board ${creds.pinterestBoardId}`
            : "Generates ready-to-pin copy & portal shortcut until API credentials are configured.",
      },
      facebook: {
        id: "facebook",
        name: DESTINATION_MAP.facebook.name,
        connected: Boolean(creds.metaAccessToken && creds.metaPageId),
        hasToken: Boolean(creds.metaAccessToken),
        tokenHint: maskSecret(creds.metaAccessToken),
        pageId: creds.metaPageId,
        mode:
          creds.metaAccessToken && creds.metaPageId
            ? "Meta Graph API"
            : "Ready Pack (add Meta Token + Page ID)",
        detail:
          creds.metaAccessToken && creds.metaPageId
            ? `Connected to Page ${creds.metaPageId}`
            : "Generates formatted Facebook caption & image pack until Meta Graph token is connected.",
      },
      instagram: {
        id: "instagram",
        name: DESTINATION_MAP.instagram.name,
        connected: Boolean(creds.metaAccessToken && creds.metaIgUserId),
        hasToken: Boolean(creds.metaAccessToken),
        tokenHint: maskSecret(creds.metaAccessToken),
        igUserId: creds.metaIgUserId,
        mode:
          creds.metaAccessToken && creds.metaIgUserId
            ? "Instagram Graph API"
            : "Ready Pack (add Meta Token + IG Business ID)",
        detail:
          creds.metaAccessToken && creds.metaIgUserId
            ? `Connected to IG Account ${creds.metaIgUserId}`
            : "Generates formatted Instagram caption + hashtags until Meta IG Business ID is connected.",
      },
      shutterstock: {
        id: "shutterstock",
        name: DESTINATION_MAP.shutterstock.name,
        connected: Boolean(creds.shutterstockWebhookUrl || creds.shutterstockApiToken),
        hasToken: Boolean(creds.shutterstockApiToken),
        tokenHint: maskSecret(creds.shutterstockApiToken),
        webhookUrl: creds.shutterstockWebhookUrl,
        mode: creds.shutterstockWebhookUrl
          ? "Contributor Webhook"
          : creds.shutterstockApiToken
            ? "Shutterstock API"
            : "Ready Pack + CSV Export",
        detail: creds.shutterstockWebhookUrl
          ? "Dispatches asset + IPTC keywords to your configured automation webhook."
          : "Builds Shutterstock-ready 50-keyword CSV & metadata pack for direct contributor upload.",
      },
      "adobe-stock": {
        id: "adobe-stock",
        name: DESTINATION_MAP["adobe-stock"].name,
        connected: Boolean(creds.adobeStockWebhookUrl),
        webhookUrl: creds.adobeStockWebhookUrl,
        mode: creds.adobeStockWebhookUrl
          ? "Contributor / SFTP Webhook"
          : "Ready Pack + Adobe CSV Export",
        detail: creds.adobeStockWebhookUrl
          ? "Dispatches asset + Adobe Stock CSV row to your configured SFTP/automation webhook."
          : "Generates Adobe Stock-compliant CSV (Filename, Title, Keywords, Category, Releases) & copy pack.",
      },
    },
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? "")
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function buildManualPack(channel, image, payload) {
  const tags = normalizeTagArray(payload.keywords || payload.tags || payload.hashtags || image.tags)
  const hashtags = payload.hashtags || formatHashtags(tags)
  const fileName = (image.s3Key ? image.s3Key.split("/").pop() : `${image.title || "photo"}.jpg`) || "photo.jpg"

  if (channel === "adobe-stock") {
    const csvHeader = "Filename,Title,Keywords,Category,Releases"
    const csvRow = [
      fileName,
      String(payload.title || image.title || "").slice(0, 200),
      tags.slice(0, 49).join(", "),
      payload.category || "People",
      payload.modelRelease ? "Yes" : "",
    ]
      .map(escapeCsvCell)
      .join(",")

    return {
      portalUrl: DESTINATION_MAP["adobe-stock"].portalUrl,
      title: String(payload.title || image.title || "").slice(0, 200),
      description: payload.description || "",
      keywords: tags.slice(0, 49).join(", "),
      csvContent: `${csvHeader}\n${csvRow}`,
      fileName,
      camera: image.camera || "",
      imageUrl: image.src,
    }
  }

  if (channel === "shutterstock") {
    const csvHeader = "Filename,Description,Keywords,Categories,Editorial,Mature"
    const csvRow = [
      fileName,
      payload.description || payload.title || image.title || "",
      tags.slice(0, 50).join(", "),
      payload.category || "People",
      payload.licenseType === "editorial" ? "Yes" : "No",
      payload.matureContent ? "Yes" : "No",
    ]
      .map(escapeCsvCell)
      .join(",")

    return {
      portalUrl: DESTINATION_MAP.shutterstock.portalUrl,
      title: payload.title || image.title || "",
      description: payload.description || "",
      keywords: tags.slice(0, 50).join(", "),
      csvContent: `${csvHeader}\n${csvRow}`,
      fileName,
      camera: image.camera || "",
      imageUrl: image.src,
    }
  }

  return {
    portalUrl: DESTINATION_MAP[channel]?.portalUrl || "",
    title: payload.title || image.title || "",
    caption: [payload.description || "", hashtags].filter(Boolean).join("\n\n"),
    hashtags,
    linkUrl: payload.linkUrl || "",
    altText: payload.alt || image.alt || image.title || "",
    camera: image.camera || "",
    imageUrl: image.src,
  }
}

export async function dispatchDestination({ channel, image, payload = {}, scheduledAt = null }) {
  const creds = await resolveRuntimeCredentials()

  if (channel === "main-website") {
    const publishDate = scheduledAt ? new Date(scheduledAt) : null
    const isFuture = publishDate && !Number.isNaN(publishDate.getTime()) && publishDate > new Date()

    const updated = await updateImage(image.id, {
      title: payload.title ?? image.title,
      alt: payload.alt ?? image.alt,
      description: payload.description ?? image.description,
      tags: payload.tags ?? payload.keywords ?? image.tags,
      categoryId: payload.categoryId || image.categoryId || undefined,
      subcategoryId: payload.subcategoryId !== undefined ? payload.subcategoryId : image.subcategoryId,
      ...(payload.categoryId && image.heroOnly ? { heroOnly: false } : {}),
      featured: typeof payload.featured === "boolean" ? payload.featured : image.featured,
      status: isFuture ? "scheduled" : "published",
      publishAt: isFuture ? publishDate.toISOString() : null,
    })

    return {
      status: isFuture ? "scheduled" : "sent",
      result: {
        mode: "direct-db",
        externalId: updated.id,
        externalUrl: "/",
        message: isFuture
          ? `Scheduled on main portfolio for ${publishDate.toLocaleString()}.`
          : "Published live to main portfolio website.",
        dispatchedAt: new Date().toISOString(),
      },
    }
  }

  if (channel === "pinterest") {
    const boardId = payload.boardId || creds.pinterestBoardId
    if (!creds.pinterestAccessToken || !boardId) {
      return {
        status: "ready_pack",
        result: {
          mode: "manual-pack",
          message:
            "Pinterest API token or Board ID not configured yet — ready-to-pin package created.",
          pack: buildManualPack("pinterest", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    const baseUrl = creds.pinterestSandbox
      ? "https://api-sandbox.pinterest.com"
      : "https://api.pinterest.com"

    const body = {
      board_id: boardId,
      title: String(payload.title || image.title || "").slice(0, 100),
      description: String(payload.description || "").slice(0, 800),
      alt_text: String(payload.alt || image.alt || image.title || "").slice(0, 500),
      media_source: {
        source_type: "image_url",
        url: image.src,
      },
      ...(payload.linkUrl ? { link: payload.linkUrl } : {}),
    }

    const response = await fetch(`${baseUrl}/v5/pins`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.pinterestAccessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        status: "failed",
        result: {
          mode: "pinterest-api-v5",
          message: data?.message || `Pinterest API returned ${response.status}.`,
          pack: buildManualPack("pinterest", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    return {
      status: "sent",
      result: {
        mode: "pinterest-api-v5",
        externalId: data.id || "",
        externalUrl: data.id ? `https://www.pinterest.com/pin/${data.id}/` : "",
        message: "Pin created on Pinterest.",
        dispatchedAt: new Date().toISOString(),
      },
    }
  }

  if (channel === "facebook") {
    if (!creds.metaAccessToken || !creds.metaPageId) {
      return {
        status: "ready_pack",
        result: {
          mode: "manual-pack",
          message: "Meta Page token or Page ID not configured — Facebook post pack created.",
          pack: buildManualPack("facebook", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    const body = {
      url: image.src,
      message: String(payload.description || payload.title || image.title || ""),
      published: true,
      access_token: creds.metaAccessToken,
    }

    const publishDate = scheduledAt ? new Date(scheduledAt) : null
    if (publishDate && !Number.isNaN(publishDate.getTime())) {
      const diffMinutes = (publishDate.getTime() - Date.now()) / 60000
      if (diffMinutes >= 10 && diffMinutes <= 30 * 24 * 60) {
        body.published = false
        body.scheduled_publish_time = Math.floor(publishDate.getTime() / 1000)
      }
    }

    const response = await fetch(
      `https://graph.facebook.com/v22.0/${encodeURIComponent(creds.metaPageId)}/photos`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    )
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        status: "failed",
        result: {
          mode: "meta-graph-api",
          message: data?.error?.message || `Meta Graph API returned ${response.status}.`,
          pack: buildManualPack("facebook", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    return {
      status: body.published ? "sent" : "scheduled",
      result: {
        mode: "meta-graph-api",
        externalId: data.post_id || data.id || "",
        externalUrl: data.id ? `https://www.facebook.com/${data.id}` : "",
        message: body.published
          ? "Photo posted to Facebook Page."
          : `Natively scheduled on Facebook Page for ${publishDate.toLocaleString()}.`,
        dispatchedAt: new Date().toISOString(),
      },
    }
  }

  if (channel === "instagram") {
    if (!creds.metaAccessToken || !creds.metaIgUserId) {
      return {
        status: "ready_pack",
        result: {
          mode: "manual-pack",
          message:
            "Meta token or Instagram Business ID not configured — Instagram caption pack created.",
          pack: buildManualPack("instagram", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    const containerRes = await fetch(
      `https://graph.facebook.com/v22.0/${encodeURIComponent(creds.metaIgUserId)}/media`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: image.src,
          caption: String(payload.description || payload.title || image.title || "").slice(0, 2200),
          alt_text: String(payload.alt || image.alt || image.title || "").slice(0, 1000),
          access_token: creds.metaAccessToken,
        }),
      },
    )
    const containerData = await containerRes.json().catch(() => ({}))

    if (!containerRes.ok || !containerData.id) {
      return {
        status: "failed",
        result: {
          mode: "instagram-graph-api",
          message:
            containerData?.error?.message || `Instagram container API returned ${containerRes.status}.`,
          pack: buildManualPack("instagram", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    const publishRes = await fetch(
      `https://graph.facebook.com/v22.0/${encodeURIComponent(creds.metaIgUserId)}/media_publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creation_id: containerData.id,
          access_token: creds.metaAccessToken,
        }),
      },
    )
    const publishData = await publishRes.json().catch(() => ({}))

    if (!publishRes.ok) {
      return {
        status: "failed",
        result: {
          mode: "instagram-graph-api",
          message:
            publishData?.error?.message || `Instagram publish API returned ${publishRes.status}.`,
          pack: buildManualPack("instagram", image, payload),
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    return {
      status: "sent",
      result: {
        mode: "instagram-graph-api",
        externalId: publishData.id || "",
        externalUrl: "",
        message: "Published to Instagram feed.",
        dispatchedAt: new Date().toISOString(),
      },
    }
  }

  if (channel === "shutterstock" || channel === "adobe-stock") {
    const webhookUrl =
      channel === "shutterstock" ? creds.shutterstockWebhookUrl : creds.adobeStockWebhookUrl
    const manualPack = buildManualPack(channel, image, payload)

    if (!webhookUrl) {
      return {
        status: "ready_pack",
        result: {
          mode: "manual-pack",
          message: `${DESTINATION_MAP[channel].name} metadata & CSV pack generated for contributor portal upload.`,
          pack: manualPack,
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(channel === "shutterstock" && creds.shutterstockApiToken
          ? { Authorization: `Bearer ${creds.shutterstockApiToken}` }
          : {}),
      },
      body: JSON.stringify({
        destination: channel,
        image: {
          id: image.id,
          src: image.src,
          title: payload.title || image.title,
          camera: image.camera || "",
          exif: image.exif || null,
        },
        payload,
        csvContent: manualPack.csvContent,
      }),
    })

    if (!response.ok) {
      return {
        status: "failed",
        result: {
          mode: "contributor-webhook",
          message: `Webhook returned ${response.status}. Ready pack attached for manual upload.`,
          pack: manualPack,
          dispatchedAt: new Date().toISOString(),
        },
      }
    }

    return {
      status: "sent",
      result: {
        mode: "contributor-webhook",
        externalId: "",
        externalUrl: DESTINATION_MAP[channel].portalUrl,
        message: `Dispatched to ${DESTINATION_MAP[channel].name} webhook.`,
        pack: manualPack,
        dispatchedAt: new Date().toISOString(),
      },
    }
  }

  throw new Error(`Unsupported destination: ${channel}`)
}
