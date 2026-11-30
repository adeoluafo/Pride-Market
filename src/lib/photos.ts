import { AVATAR_MAX_BYTES, AVATAR_SIZE, IMAGE_MAX_DIMENSION, MAX_IMAGE_BYTES, MAX_SOURCE_BYTES } from '../../shared/images'
import { imageApi } from './api'

/** A photo chosen for a listing that hasn't been saved yet (it has no id to upload to). */
export interface PendingPhoto {
  key: string
  blob: Blob
  previewUrl: string
  alt: string
}

/** Uploads photos picked before the listing existed. Returns how many failed. */
export async function uploadPending(listingId: string, pending: PendingPhoto[]): Promise<number> {
  let failed = 0
  for (const p of pending) {
    try {
      await imageApi.upload(listingId, p.blob, p.alt)
    } catch {
      failed++
    }
  }
  return failed
}

/**
 * Shrinks a photo in the browser before upload:
 * - resizes so the longest side is at most 1600px (phone photos are often 4000px+ and 5–10 MB),
 * - applies the camera's rotation so it isn't sideways,
 * - re-encodes as JPEG, which also strips hidden metadata such as the GPS location where it was taken.
 * Throws an Error with a seller-friendly message if the file can't be used.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" isn't a photo. Use a JPG, PNG or WebP image.`)
  if (file.size > MAX_SOURCE_BYTES) throw new Error(`"${file.name}" is over 25 MB. Choose a smaller photo.`)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(`"${file.name}" couldn't be opened. Try saving it as a JPG or PNG first.`)
  }

  const scale = Math.min(1, IMAGE_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser could not process this photo.')
  ctx.fillStyle = '#ffffff' // transparent PNGs get a white background instead of black
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= MAX_IMAGE_BYTES) return blob
  }
  throw new Error(`"${file.name}" is too detailed to compress under 3 MB. Try a different photo.`)
}

/**
 * Profile picture: crops the middle square of the photo, shrinks it to 512 × 512 and re-encodes it as JPEG
 * (upright, no hidden metadata such as location).
 */
export async function prepareAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error("That file isn't a photo. Use a JPG, PNG or WebP image.")
  if (file.size > MAX_SOURCE_BYTES) throw new Error('That photo is over 25 MB. Choose a smaller one.')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error("That photo couldn't be opened. Try saving it as a JPG or PNG first.")
  }
  const side = Math.min(bitmap.width, bitmap.height)
  const out = Math.min(AVATAR_SIZE, side)
  const canvas = document.createElement('canvas')
  canvas.width = out
  canvas.height = out
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser could not process this photo.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out, out)
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out)
  bitmap.close()
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= AVATAR_MAX_BYTES) return blob
  }
  throw new Error('That photo is too detailed to use. Try a different one.')
}
