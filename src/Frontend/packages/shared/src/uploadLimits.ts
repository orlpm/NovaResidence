export const maxUploadBytes = 8 * 1024 * 1024

export interface UploadableFile {
  uri?: string
  name: string
  type?: string
  size?: number
}

export function fileExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? ''
}

export function uploadRejection(
  file: { name: string; size?: number },
  allowedExtensions: string[]
): string | null {
  if (!allowedExtensions.includes(fileExtension(file.name))) {
    return 'Formato no permitido'
  }

  if (typeof file.size === 'number' && file.size > maxUploadBytes) {
    return 'El archivo no debe superar 8MB'
  }

  return null
}

export function appendFileToFormData(formData: FormData, fieldName: string, file: UploadableFile | Blob): void {
  if (typeof Blob !== 'undefined' && file instanceof Blob) {
    formData.append(fieldName, file)
    return
  }

  const rnFile = file as UploadableFile
  if (rnFile.uri) {
    formData.append(fieldName, {
      uri: rnFile.uri,
      name: rnFile.name,
      type: rnFile.type || 'application/octet-stream'
    } as unknown as Blob)
  }
}
