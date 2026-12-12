import exifr from "exifr"

const MAKE_ALIASES = {
  "SONY": "Sony",
  "CANON": "Canon",
  "NIKON CORPORATION": "Nikon",
  "NIKON": "Nikon",
  "LEICA CAMERA AG": "Leica",
  "LEICA": "Leica",
  "FUJIFILM": "Fujifilm",
  "HASSELBLAD": "Hasselblad",
  "APPLE": "Apple",
  "OM DIGITAL SOLUTIONS": "OM System",
  "OLYMPUS CORPORATION": "Olympus",
  "OLYMPUS IMAGING CORP.": "Olympus",
  "PANASONIC": "Panasonic",
  "RICOH IMAGING COMPANY, LTD.": "Ricoh",
  "SIGMA": "Sigma",
  "PHASE ONE": "Phase One",
}

const MODEL_FRIENDLY_NAMES = {
  "ILCE-7RM5": "Sony α7R V",
  "ILCE-7RM4": "Sony α7R IV",
  "ILCE-7RM3": "Sony α7R III",
  "ILCE-7M4": "Sony α7 IV",
  "ILCE-7M3": "Sony α7 III",
  "ILCE-7SM3": "Sony α7S III",
  "ILCE-7CR": "Sony α7CR",
  "ILCE-7CM2": "Sony α7C II",
  "ILCE-9M3": "Sony α9 III",
  "ILCE-1": "Sony α1",
  "ILME-FX3": "Sony FX3",
  "DSC-RX1RM2": "Sony RX1R II",
  "NIKON Z 9": "Nikon Z9",
  "NIKON Z 8": "Nikon Z8",
  "NIKON Z 7_2": "Nikon Z7 II",
  "NIKON Z 6_3": "Nikon Z6 III",
  "NIKON Z 6_2": "Nikon Z6 II",
  "NIKON Z F": "Nikon Zf",
  "LEICA M11": "Leica M11",
  "LEICA Q3": "Leica Q3",
  "LEICA Q2": "Leica Q2",
  "LEICA SL3": "Leica SL3",
  "LEICA SL2": "Leica SL2",
}

function normalizeMake(rawMake) {
  const cleaned = String(rawMake || "").trim()
  if (!cleaned) {
    return ""
  }
  const upper = cleaned.toUpperCase()
  return MAKE_ALIASES[upper] || cleaned
}

export function formatCameraDisplay(rawMake, rawModel) {
  const make = normalizeMake(rawMake)
  const model = String(rawModel || "").trim()

  if (!make && !model) {
    return ""
  }

  const friendly = MODEL_FRIENDLY_NAMES[model.toUpperCase()]
  if (friendly) {
    return friendly
  }

  if (!model) {
    return make
  }
  if (!make) {
    return model
  }

  if (model.toLowerCase().startsWith(make.toLowerCase())) {
    return model
  }

  return `${make} ${model}`
}

function formatShutterSpeed(exposureTime) {
  const value = Number(exposureTime)
  if (!Number.isFinite(value) || value <= 0) {
    return ""
  }
  if (value >= 1) {
    const rounded = Number.isInteger(value) ? value : Number(value.toFixed(1))
    return `${rounded}s`
  }
  const denominator = Math.round(1 / value)
  return denominator > 1 ? `1/${denominator}s` : `${value.toFixed(2)}s`
}

function formatAperture(fNumber) {
  const value = Number(fNumber)
  if (!Number.isFinite(value) || value <= 0) {
    return ""
  }
  const rounded = Number.isInteger(value) ? value : Number(value.toFixed(1))
  return `f/${rounded}`
}

function formatFocalLength(focalLength) {
  const value = Number(focalLength)
  if (!Number.isFinite(value) || value <= 0) {
    return ""
  }
  return `${Math.round(value)}mm`
}

function gcd(a, b) {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y) {
    const t = y
    y = x % y
    x = t
  }
  return x || 1
}

function simplifyAspectRatio(width, height) {
  const w = Number(width)
  const h = Number(height)
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return "4/5"
  }
  const divisor = gcd(Math.round(w), Math.round(h))
  const rw = Math.round(w) / divisor
  const rh = Math.round(h) / divisor
  if (rw <= 24 && rh <= 24) {
    return `${rw}/${rh}`
  }
  return `${Math.round(w)}/${Math.round(h)}`
}

function getImageDimensionsFromFile(file) {
  if (typeof window === "undefined" || !file) {
    return Promise.resolve({ width: null, height: null })
  }

  const objectUrl = URL.createObjectURL(file)
  return new Promise((resolve) => {
    const img = new window.Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ width: img.naturalWidth || img.width || null, height: img.naturalHeight || img.height || null })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ width: null, height: null })
    }
    img.src = objectUrl
  })
}

function normalizeTextValue(value) {
  if (!value) {
    return ""
  }
  if (typeof value === "string") {
    return value.trim()
  }
  if (typeof value === "object" && typeof value.value === "string") {
    return value.value.trim()
  }
  return ""
}

function normalizeKeywordList(raw) {
  if (!raw) {
    return []
  }
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item || "").trim()).filter(Boolean)
  }
  return String(raw)
    .split(/[,;]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export async function extractImageMetadata(file) {
  if (!file) {
    return {
      camera: "",
      aspectRatio: "4/5",
      exif: null,
      embeddedTitle: "",
      embeddedDescription: "",
      embeddedTags: [],
    }
  }

  const [parsed, dimensions] = await Promise.all([
    exifr
      .parse(file, {
        tiff: true,
        ifd0: true,
        exif: true,
        xmp: true,
        iptc: true,
        gps: false,
        mergeOutput: true,
        translateKeys: true,
        translateValues: true,
        reviveValues: true,
      })
      .catch(() => null),
    getImageDimensionsFromFile(file),
  ])

  const width =
    dimensions.width ||
    Number(parsed?.ExifImageWidth || parsed?.ImageWidth || 0) ||
    null
  const height =
    dimensions.height ||
    Number(parsed?.ExifImageHeight || parsed?.ImageHeight || 0) ||
    null

  const cameraMake = normalizeMake(parsed?.Make)
  const cameraModel = String(parsed?.Model || "").trim()
  const cameraDisplay = formatCameraDisplay(parsed?.Make, parsed?.Model)
  const lens = String(parsed?.LensModel || parsed?.Lens || "").trim()
  const focalLength = formatFocalLength(parsed?.FocalLengthIn35mmFormat || parsed?.FocalLength)
  const aperture = formatAperture(parsed?.FNumber || parsed?.ApertureValue)
  const shutterSpeed = formatShutterSpeed(parsed?.ExposureTime)
  const rawIso = parsed?.ISO || parsed?.ISOSpeedRatings
  const iso = rawIso ? String(Array.isArray(rawIso) ? rawIso[0] : rawIso) : ""

  let takenAt = ""
  const rawDate = parsed?.DateTimeOriginal || parsed?.CreateDate
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    takenAt = rawDate.toISOString()
  } else if (typeof rawDate === "string" && rawDate.trim()) {
    takenAt = rawDate.trim()
  }

  const exif = {
    cameraMake,
    cameraModel,
    cameraDisplay,
    lens,
    focalLength,
    aperture,
    shutterSpeed,
    iso,
    takenAt,
    width,
    height,
  }

  const hasExif = Boolean(
    cameraDisplay || lens || focalLength || aperture || shutterSpeed || iso || takenAt,
  )

  const embeddedTitle =
    normalizeTextValue(parsed?.ObjectName) ||
    normalizeTextValue(parsed?.title) ||
    normalizeTextValue(parsed?.Headline)
  const embeddedDescription =
    normalizeTextValue(parsed?.ImageDescription) ||
    normalizeTextValue(parsed?.Caption) ||
    normalizeTextValue(parsed?.description)
  const embeddedTags = [
    ...new Set([
      ...normalizeKeywordList(parsed?.Keywords),
      ...normalizeKeywordList(parsed?.subject),
    ]),
  ]

  return {
    camera: cameraDisplay,
    aspectRatio: simplifyAspectRatio(width, height),
    exif: hasExif || (width && height) ? exif : null,
    embeddedTitle,
    embeddedDescription,
    embeddedTags,
  }
}

export function formatExifBadges(camera, exif) {
  const parts = []
  const body = String(camera || exif?.cameraDisplay || "").trim()
  if (body) {
    parts.push(body)
  }
  if (exif?.lens) {
    parts.push(exif.lens)
  }
  if (exif?.focalLength) {
    parts.push(exif.focalLength)
  }
  if (exif?.aperture) {
    parts.push(exif.aperture)
  }
  if (exif?.shutterSpeed) {
    parts.push(exif.shutterSpeed)
  }
  if (exif?.iso) {
    parts.push(`ISO ${exif.iso}`)
  }
  return parts
}
