export interface NativePushResult {
  ok: boolean
  message: string
}

export async function enableNativePush(): Promise<NativePushResult> {
  return {
    ok: false,
    message: 'En el navegador los avisos se activan con el permiso del sitio. iPhone y Android usan esta misma pantalla cuando la app está instalada.'
  }
}
