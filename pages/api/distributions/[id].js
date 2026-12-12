import { deleteDistributionJob, updateDistributionChannel } from "@/lib/distributions"
import { isMongoConfigured } from "@/lib/mongodb"

export default async function handler(req, res) {
  if (!isMongoConfigured()) {
    return res.status(400).json({ error: "MongoDB is not configured" })
  }

  const { id } = req.query

  try {
    if (req.method === "PATCH") {
      const updated = await updateDistributionChannel(id, req.body || {})
      return res.status(200).json(updated)
    }

    if (req.method === "DELETE") {
      const result = await deleteDistributionJob(id)
      return res.status(200).json(result)
    }

    res.setHeader("Allow", "PATCH, DELETE")
    return res.status(405).json({ error: "Method not allowed" })
  } catch (error) {
    return res.status(400).json({ error: error.message })
  }
}
