const photoTypes = ['image/jpeg','image/png','image/webp']
export const photoAccept = photoTypes.join(',')

export async function compressedPhoto(file: File, purpose: 'post' | 'profile' = 'post'): Promise<string> {
  if (!photoTypes.includes(file.type) || file.size > 8_000_000 || file.size === 0) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP de até 8 MB.')
  }
  const source = await createImageBitmap(file)
  try {
    const square = purpose === 'profile'
    const side = Math.min(source.width,source.height)
    const width = square ? side : source.width
    const height = square ? side : source.height
    const ratio = Math.min(1, (square ? 384 : 1200) / Math.max(width,height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * ratio))
    canvas.height = Math.max(1, Math.round(height * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('A imagem não pôde ser processada.')
    if (square) {
      context.fillStyle = '#0A0A0A'
      context.fillRect(0,0,canvas.width,canvas.height)
    }
    context.drawImage(source,(source.width-width)/2,(source.height-height)/2,width,height,0,0,canvas.width,canvas.height)
    return canvas.toDataURL(square ? 'image/jpeg' : 'image/webp', .75)
  } finally { source.close() }
}
