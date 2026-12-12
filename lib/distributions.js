import { ObjectId } from "mongodb"

import { dispatchDestination } from "@/lib/connectors"
import { DESTINATION_MAP } from "@/lib/destinations"
import { getDb, isMongoConfigured } from "@/lib/mongodb"
import { getImageById } from "@/lib/portfolio"

async function requireDb() {
  if (!isMongoConfigured()) {
    throw new Error("MongoDB is not configured")
  }
  return getDb()
}

function serializeJob(doc) {
  return {
    id: doc._id.toString(),
    imageId: doc.imageId ? doc.imageId.toString() : "",
    imageSnapshot: doc.imageSnapshot || {},
    scheduleMode: doc.scheduleMode || "now",
    scheduledAt: doc.scheduledAt ? new Date(doc.scheduledAt).toISOString() : null,
    timezone: doc.timezone || "America/Los_Angeles",
    destinations: (doc.destinations || []).map((item) => ({
      channel: item.channel,
      name: DESTINATION_MAP[item.channel]?.name || item.channel,
      enabled: Boolean(item.enabled),
      status: item.status || "pending",
      scheduledAt: item.scheduledAt ? new Date(item.scheduledAt).toISOString() : null,
      payload: item.payload || {},
      result: item.result || null,
    })),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  }
}

export async function listDistributions({ limit = 60 } = {}) {
  const db = await requireDb()
  const docs = await db
    .collection("distributions")
    .find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()

  return docs.map(serializeJob)
}

export async function createAndProcessDistribution(input = {}) {
  const db = await requireDb()
  const imageId = String(input.imageId || "").trim()
  if (!ObjectId.isValid(imageId)) {
    throw new Error("Valid imageId is required")
  }

  const image = await getImageById(imageId)
  if (!image) {
    throw new Error("Image not found")
  }

  const scheduleMode = input.scheduleMode === "scheduled" ? "scheduled" : "now"
  const globalScheduleDate =
    scheduleMode === "scheduled" && input.scheduledAt ? new Date(input.scheduledAt) : new Date()
  if (Number.isNaN(globalScheduleDate.getTime())) {
    throw new Error("Invalid schedule date/time")
  }

  const requestedDestinations = Array.isArray(input.destinations) ? input.destinations : []
  const enabledDestinations = requestedDestinations.filter((item) => item && item.enabled && DESTINATION_MAP[item.channel])

  if (enabledDestinations.length === 0) {
    throw new Error("Select at least one destination")
  }

  const now = new Date()
  const processedDestinations = []

  for (const dest of enabledDestinations) {
    const channel = dest.channel
    const payload = dest.payload || {}
    const channelDate =
      scheduleMode === "scheduled" && dest.scheduledAt
        ? new Date(dest.scheduledAt)
        : globalScheduleDate

    if (Number.isNaN(channelDate.getTime())) {
      throw new Error(`Invalid schedule time for ${channel}`)
    }

    const isFuture = scheduleMode === "scheduled" && channelDate > now

    if (channel === "main-website") {
      // Main website updates immediately if due now, or sets status="scheduled" + publishAt for future
      const outcome = await dispatchDestination({
        channel,
        image,
        payload,
        scheduledAt: isFuture ? channelDate.toISOString() : null,
      })
      processedDestinations.push({
        channel,
        enabled: true,
        status: outcome.status,
        scheduledAt: isFuture ? channelDate : now,
        payload,
        result: outcome.result,
      })
      continue
    }

    if (isFuture) {
      // If Facebook has Meta credentials and is scheduled within Meta's native scheduling window (10m..30d),
      // schedule natively via Facebook Graph API; otherwise keep as scheduled in MongoDB queue
      if (channel === "facebook") {
        const diffMins = (channelDate.getTime() - now.getTime()) / 60000
        if (diffMins >= 10 && diffMins <= 30 * 24 * 60) {
          const outcome = await dispatchDestination({
            channel,
            image,
            payload,
            scheduledAt: channelDate.toISOString(),
          })
          if (outcome.status === "scheduled" || outcome.status === "sent") {
            processedDestinations.push({
              channel,
              enabled: true,
              status: outcome.status,
              scheduledAt: channelDate,
              payload,
              result: outcome.result,
            })
            continue
          }
        }
      }

      processedDestinations.push({
        channel,
        enabled: true,
        status: "scheduled",
        scheduledAt: channelDate,
        payload,
        result: {
          mode: "scheduled-queue",
          message: `Queued for ${channelDate.toLocaleString()}.`,
        },
      })
    } else {
      const outcome = await dispatchDestination({
        channel,
        image,
        payload,
        scheduledAt: null,
      })
      processedDestinations.push({
        channel,
        enabled: true,
        status: outcome.status,
        scheduledAt: now,
        payload,
        result: outcome.result,
      })
    }
  }

  const document = {
    imageId: new ObjectId(imageId),
    imageSnapshot: {
      id: image.id,
      title: image.title,
      src: image.src,
      aspectRatio: image.aspectRatio,
      camera: image.camera || "",
      exif: image.exif || null,
    },
    scheduleMode,
    scheduledAt: globalScheduleDate,
    timezone: String(input.timezone || "America/Los_Angeles"),
    destinations: processedDestinations,
    createdAt: now,
    updatedAt: now,
  }

  const inserted = await db.collection("distributions").insertOne(document)
  return serializeJob({ _id: inserted.insertedId, ...document })
}

export async function processDueDistributions() {
  const db = await requireDb()
  const now = new Date()

  const jobs = await db
    .collection("distributions")
    .find({
      destinations: {
        $elemMatch: {
          status: "scheduled",
          scheduledAt: { $lte: now },
        },
      },
    })
    .toArray()

  let processedCount = 0

  for (const job of jobs) {
    const image = await getImageById(job.imageId.toString()).catch(() => null)
    if (!image) {
      continue
    }

    let changed = false
    const updatedDestinations = []

    for (const dest of job.destinations || []) {
      if (dest.status === "scheduled" && dest.scheduledAt && new Date(dest.scheduledAt) <= now) {
        const outcome = await dispatchDestination({
          channel: dest.channel,
          image,
          payload: dest.payload || {},
          scheduledAt: null,
        })
        updatedDestinations.push({
          ...dest,
          status: outcome.status,
          result: outcome.result,
        })
        processedCount += 1
        changed = true
      } else {
        updatedDestinations.push(dest)
      }
    }

    if (changed) {
      await db.collection("distributions").updateOne(
        { _id: job._id },
        {
          $set: {
            destinations: updatedDestinations,
            updatedAt: new Date(),
          },
        },
      )
    }
  }

  return { processedCount }
}

export async function updateDistributionChannel(jobId, { channel, action, scheduledAt, payload }) {
  const db = await requireDb()
  if (!ObjectId.isValid(jobId)) {
    throw new Error("Invalid distribution job id")
  }

  const objectId = new ObjectId(jobId)
  const job = await db.collection("distributions").findOne({ _id: objectId })
  if (!job) {
    throw new Error("Distribution job not found")
  }

  const image = await getImageById(job.imageId.toString()).catch(() => null)
  const nextDestinations = []

  for (const dest of job.destinations || []) {
    if (dest.channel !== channel) {
      nextDestinations.push(dest)
      continue
    }

    const nextPayload = payload ? { ...dest.payload, ...payload } : dest.payload || {}

    if (action === "send_now") {
      if (!image) {
        throw new Error("Source image no longer exists")
      }
      const outcome = await dispatchDestination({
        channel,
        image,
        payload: nextPayload,
        scheduledAt: null,
      })
      nextDestinations.push({
        ...dest,
        status: outcome.status,
        scheduledAt: new Date(),
        payload: nextPayload,
        result: outcome.result,
      })
    } else if (action === "mark_posted") {
      nextDestinations.push({
        ...dest,
        status: "sent",
        payload: nextPayload,
        result: {
          ...(dest.result || {}),
          mode: "manual-confirmed",
          message: "Marked as posted manually.",
          dispatchedAt: new Date().toISOString(),
        },
      })
    } else if (action === "reschedule") {
      const nextDate = new Date(scheduledAt)
      if (Number.isNaN(nextDate.getTime())) {
        throw new Error("Invalid reschedule date")
      }
      if (channel === "main-website" && image) {
        await dispatchDestination({
          channel,
          image,
          payload: nextPayload,
          scheduledAt: nextDate.toISOString(),
        })
      }
      nextDestinations.push({
        ...dest,
        status: "scheduled",
        scheduledAt: nextDate,
        payload: nextPayload,
        result: {
          mode: "scheduled-queue",
          message: `Rescheduled for ${nextDate.toLocaleString()}.`,
        },
      })
    } else if (action === "cancel") {
      nextDestinations.push({
        ...dest,
        status: "cancelled",
        payload: nextPayload,
        result: {
          mode: "cancelled",
          message: "Cancelled from queue.",
        },
      })
    } else {
      nextDestinations.push({
        ...dest,
        payload: nextPayload,
      })
    }
  }

  await db.collection("distributions").updateOne(
    { _id: objectId },
    {
      $set: {
        destinations: nextDestinations,
        updatedAt: new Date(),
      },
    },
  )

  const refreshed = await db.collection("distributions").findOne({ _id: objectId })
  return serializeJob(refreshed)
}

export async function deleteDistributionJob(jobId) {
  const db = await requireDb()
  if (!ObjectId.isValid(jobId)) {
    throw new Error("Invalid distribution job id")
  }
  await db.collection("distributions").deleteOne({ _id: new ObjectId(jobId) })
  return { deleted: true }
}
