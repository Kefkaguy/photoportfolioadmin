import { getChannelConnectionStatus, saveChannelSettings } from "@/lib/connectors"
import { isMongoConfigured } from "@/lib/mongodb"

export default async function handler(req, res) {
  if (!isMongoConfigured()) {
    return res.status(400).json({ error: "MongoDB is not configured" })
  }

  try {
    if (req.method === "GET") {
      const status = await getChannelConnectionStatus()
      return res.status(200).json(status)
    }

    if (req.method === "PUT") {
      const status = await saveChannelSettings(req.body || {})
      return res.status(200).json(status)
    }

    res.setHeader("Allow", "GET, PUT")
    return res.status(405).json({ error: "Method not allowed" })
  } catch (error) {
    return res.status(400).json({ error: error.message })
  }
}
