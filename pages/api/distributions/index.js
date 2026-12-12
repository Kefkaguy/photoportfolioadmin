import {
  createAndProcessDistribution,
  listDistributions,
  processDueDistributions,
} from "@/lib/distributions"
import { isMongoConfigured } from "@/lib/mongodb"

export default async function handler(req, res) {
  if (!isMongoConfigured()) {
    return res.status(400).json({ error: "MongoDB is not configured" })
  }

  try {
    if (req.method === "GET") {
      await processDueDistributions().catch(() => null)
      const distributions = await listDistributions()
      return res.status(200).json({ distributions })
    }

    if (req.method === "POST") {
      const job = await createAndProcessDistribution(req.body || {})
      return res.status(201).json(job)
    }

    res.setHeader("Allow", "GET, POST")
    return res.status(405).json({ error: "Method not allowed" })
  } catch (error) {
    return res.status(400).json({ error: error.message })
  }
}
