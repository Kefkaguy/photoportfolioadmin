import { listDistributions, processDueDistributions } from "@/lib/distributions"
import { isMongoConfigured } from "@/lib/mongodb"

export default async function handler(req, res) {
  if (!isMongoConfigured()) {
    return res.status(400).json({ error: "MongoDB is not configured" })
  }

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST")
    return res.status(405).json({ error: "Method not allowed" })
  }

  if (req.method === "GET" && process.env.CRON_SECRET) {
    if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ error: "Unauthorized" })
    }
  }

  try {
    const result = await processDueDistributions()
    const distributions = await listDistributions()
    return res.status(200).json({ ...result, distributions })
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to process queue" })
  }
}
