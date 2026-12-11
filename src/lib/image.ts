/** Center-crops and downsizes an uploaded image to a square WebP before upload. */
export async function prepareAvatar(file: File, size = 256): Promise<Blob> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error('Поддерживаются PNG, JPEG, WebP и GIF')
  if (file.size > 8 * 1024 * 1024) throw new Error('Файл больше 8 МБ')
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  bitmap.close()
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Не удалось обработать изображение'))), 'image/webp', 0.86),
  )
}
