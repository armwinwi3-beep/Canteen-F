const MAX_SIDE = 1200

/** Shrinks a phone photo before upload: the server accepts at most 4.5 MB, and menus load faster. */
export async function shrinkImage(file: File): Promise<File> {
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) } catch { throw new Error('เปิดรูปนี้ไม่ได้ ใช้ไฟล์ JPG, PNG หรือ WebP') }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = 'white' // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error('ย่อรูปไม่สำเร็จ ลองใช้รูปอื่น')
  return new File([blob], 'menu.jpg', { type: 'image/jpeg' })
}
