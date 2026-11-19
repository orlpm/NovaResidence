import { createHmac } from 'crypto'
import { execFileSync } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import path from 'path'

export interface CapturedWhatsapp {
  outboxId: string
  templateName: string
  lineKind: string
  toLast4: string
  providerMessageId: string
  createdAt: string
}

const outboxDir = path.resolve(process.cwd(), 'src/Backend/NovaResidence.Api/data/whatsapp-outbox')

let cachedSecrets: Map<string, string> | undefined

function userSecrets(): Map<string, string> {
  if (cachedSecrets)
    return cachedSecrets
  cachedSecrets = new Map()
  try {
    const listed = execFileSync('dotnet', [
      'user-secrets', 'list',
      '--project', 'src/Backend/NovaResidence.Api/NovaResidence.Api.csproj'
    ], { encoding: 'utf8' })
    for (const item of listed.split(/\r?\n/)) {
      const separator = item.indexOf('=')
      if (separator <= 0)
        continue
      cachedSecrets.set(item.slice(0, separator).trim(), item.slice(separator + 1).trim())
    }
  } catch {
    // Development settings are the fallback.
  }
  return cachedSecrets
}

function developmentWhatsApp(): { AppSecret?: string; VerifyToken?: string } {
  const settings = JSON.parse(readFileSync(
    path.resolve(process.cwd(), 'src/Backend/NovaResidence.Api/appsettings.Development.json'),
    'utf8'
  )) as { WhatsApp?: { AppSecret?: string; VerifyToken?: string } }
  return settings.WhatsApp ?? {}
}

export function webhookSecret(): string {
  if (process.env.WHATSAPP_APP_SECRET)
    return process.env.WHATSAPP_APP_SECRET
  const secret = userSecrets().get('WhatsApp:AppSecret') || developmentWhatsApp().AppSecret
  if (!secret)
    throw new Error('No hay secreto local para firmar el webhook')
  return secret
}

export function webhookVerifyToken(): string {
  const token = userSecrets().get('WhatsApp:VerifyToken') || developmentWhatsApp().VerifyToken
  if (!token)
    throw new Error('No hay token local para verificar el webhook')
  return token
}

export function signWebhook(body: string, secret = webhookSecret()): string {
  return 'sha256=' + createHmac('sha256', secret).update(body).digest('hex')
}

export function readWhatsappCapture(outboxId: string): CapturedWhatsapp | undefined {
  const file = path.join(outboxDir, outboxId.replace(/-/g, '') + '.json')
  if (!existsSync(file))
    return undefined
  return JSON.parse(readFileSync(file, 'utf8')) as CapturedWhatsapp
}
