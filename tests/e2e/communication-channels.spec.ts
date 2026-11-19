import { expect, test, type APIRequestContext } from '@playwright/test'
import { API_BASE, loginAPI, unwrapData } from './helpers/auth'
import { asId, createAdminCondominiumScenario } from './helpers/condominium'
import { waitForCapturedEmail } from './helpers/email-outbox'
import { createResidentAccount } from './helpers/resident'
import { readWhatsappCapture, signWebhook, webhookVerifyToken } from './helpers/whatsapp-outbox'

test.describe('Canales de aviso', () => {
  test('la campana se crea, se lee y no la marca otra persona', async ({ request }) => {
    const scenario = await createAdminCondominiumScenario(request, 'channel.bell')
    const resident = await createResidentAccount(request, scenario.superToken, scenario.unitId, 'channel.bell.resident')
    const title = `Aviso canal ${Date.now()}`
    const anonymous = await request.get(
      `${API_BASE}/notifications/unread-count/user/${resident.userId}/condominium/${scenario.condominiumId}`
    )
    expect(anonymous.status()).toBe(401)

    const residentCreate = await request.post(`${API_BASE}/notifications`, {
      headers: { Authorization: `Bearer ${resident.token}` },
      data: {
        condominiumId: scenario.condominiumId,
        userId: resident.userId,
        type: 10,
        title: 'No debe crearse',
        message: 'Un residente no publica avisos.'
      }
    })
    expect(residentCreate.status()).toBe(403)

    const created = await request.post(`${API_BASE}/notifications`, {
      headers: { Authorization: `Bearer ${scenario.adminToken}` },
      data: {
        condominiumId: scenario.condominiumId,
        userId: resident.userId,
        type: 10,
        title,
        message: 'Aviso de prueba de la campana.',
        priority: 1
      }
    })
    expect(created.ok()).toBeTruthy()
    const notificationId = asId(await created.json())

    const unread = await request.get(
      `${API_BASE}/notifications/unread-count/user/${resident.userId}/condominium/${scenario.condominiumId}`,
      { headers: { Authorization: `Bearer ${resident.token}` } }
    )
    expect(unread.ok()).toBeTruthy()
    expect(await unread.json()).toBeGreaterThan(0)

    const otherBell = await request.get(
      `${API_BASE}/notifications/unread-count/user/${scenario.adminUserId}/condominium/${scenario.condominiumId}`,
      { headers: { Authorization: `Bearer ${resident.token}` } }
    )
    expect(otherBell.status()).toBe(403)

    const foreign = await request.post(
      `${API_BASE}/notifications/${notificationId}/mark-read/user/${scenario.adminUserId}`,
      { headers: { Authorization: `Bearer ${scenario.adminToken}` } }
    )
    expect(foreign.status()).toBe(404)

    const read = await request.post(
      `${API_BASE}/notifications/${notificationId}/mark-read/user/${resident.userId}`,
      { headers: { Authorization: `Bearer ${resident.token}` } }
    )
    expect(read.status()).toBe(204)

    const removed = await request.delete(
      `${API_BASE}/notifications/${notificationId}/user/${resident.userId}`,
      { headers: { Authorization: `Bearer ${resident.token}` } }
    )
    expect(removed.status()).toBe(204)
    const missing = await request.get(
      `${API_BASE}/notifications/${notificationId}/user/${resident.userId}`,
      { headers: { Authorization: `Bearer ${resident.token}` } }
    )
    expect(missing.status()).toBe(404)
  })

  test('el dispositivo push se valida y no se llama a Expo', async ({ request }) => {
    const admin = await loginAPI(request, 'admin@novaresidence.com', 'Pass123.')
    const headers = { Authorization: `Bearer ${admin.token}` }
    const config = await request.get(`${API_BASE}/account/push/config`, { headers })
    expect(config.ok()).toBeTruthy()
    const publicKey = (await config.json()).publicKey as string
    expect(publicKey.length).toBeGreaterThan(20)

    const badPlatform = await request.post(`${API_BASE}/account/push/devices`, {
      headers,
      data: { platform: 'sms', provider: 'expo', token: 'ExponentPushToken[local]' }
    })
    expect(badPlatform.status()).toBe(400)

    const incomplete = await request.post(`${API_BASE}/account/push/devices`, {
      headers,
      data: { platform: 'web', provider: 'webpush', token: 'https://push.example.test/channel' }
    })
    expect(incomplete.status()).toBe(400)
  })

  test('WhatsApp local cubre plantillas, cuota, reenvío y webhook sin llamar a Meta', async ({ request }) => {
    test.setTimeout(180000)
    const platform = await loginAPI(request, 'superadmin@novaresidence.com', 'Pass123.')
    const platformHeaders = { Authorization: `Bearer ${platform.token}` }
    const mode = await request.get(`${API_BASE}/dev/whatsapp/mode`, { headers: platformHeaders })
    expect(mode.ok()).toBeTruthy()
    const flags = await mode.json()
    expect(flags.capture).toBeTruthy()
    expect(flags.sendingDisabled).toBeTruthy()

    const probe = await request.post(`${API_BASE}/dev/whatsapp/probe`, { headers: platformHeaders })
    expect(probe.status()).toBe(409)

    const wrongVerify = await request.get(`${API_BASE}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=no-es-el-token&hub.challenge=123456`)
    expect(wrongVerify.status()).toBe(401)
    const badChallenge = await request.get(`${API_BASE}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(webhookVerifyToken())}&hub.challenge=12-34`)
    expect(badChallenge.status()).toBe(401)

    const scenario = await createAdminCondominiumScenario(request, 'channel.wa')
    const resident = await createResidentAccount(request, scenario.superToken, scenario.unitId, 'channel.wa.resident')
    const adminHeaders = { Authorization: `Bearer ${scenario.adminToken}` }
    const residentHeaders = { Authorization: `Bearer ${resident.token}` }
    const phoneNumberId = `9${Date.now()}`

    expect((await request.get(`${API_BASE}/dev/whatsapp/mode`, { headers: residentHeaders })).status()).toBe(404)
    expect((await request.post(`${API_BASE}/platform/whatsapp/notices`, {
      headers: adminHeaders,
      data: { condominiumId: scenario.condominiumId, noticeCode: 'cuenta_lista' }
    })).status()).toBe(403)
    expect((await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/session`, {
      headers: residentHeaders,
      data: sessionBody(phoneNumberId)
    })).status()).toBe(403)

    const connected = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/session`, {
      headers: adminHeaders,
      data: sessionBody(phoneNumberId)
    })
    expect(connected.ok()).toBeTruthy()
    expect(JSON.stringify(await connected.json())).not.toContain('local-channel-token')

    const chargeId = await createCharge(request, adminHeaders, scenario.condominiumId, scenario.unitId, resident.userId)
    const blocked = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'cobranza_vencida' }
    })
    expect((await blocked.json()).reason).toBe('sin_consentimiento')
    await dispatch(request, platformHeaders)
    const fallbackMail = await waitForCapturedEmail(resident.email, 'Aviso de cobranza')
    expect(fallbackMail.body).toContain('sigue pendiente')

    expect((await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: residentHeaders,
      data: { condominiumId: scenario.condominiumId, scope: 'resident', source: 'app', accepted: true }
    })).ok()).toBeTruthy()

    for (const template of ['cobranza_vencida', 'bloqueo_amenidades', 'corte_servicio']) {
      const id = template === 'cobranza_vencida'
        ? chargeId
        : await createCharge(request, adminHeaders, scenario.condominiumId, scenario.unitId, resident.userId)
      const queued = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
        headers: adminHeaders,
        data: { chargeId: id, template }
      })
      expect(queued.ok()).toBeTruthy()
      const body = await queued.json()
      expect(body.status).toBe('queued')
      await dispatchUntilSent(request, platformHeaders, adminHeaders, scenario.condominiumId, body.outboxId)
      const captured = readWhatsappCapture(body.outboxId)
      expect(captured?.templateName).toBe(template)
      expect(captured?.lineKind).toBe('condo')
      expect(captured?.toLast4).toBe('5678')
      const view = await request.get(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/outbox/${body.outboxId}`, { headers: adminHeaders })
      const viewBody = await view.json()
      expect(viewBody.toLast4).toBe('5678')
      expect(JSON.stringify(viewBody)).not.toContain('5255')
    }

    const overQuota = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: {
        chargeId: await createCharge(request, adminHeaders, scenario.condominiumId, scenario.unitId, resident.userId),
        template: 'cobranza_vencida'
      }
    })
    expect((await overQuota.json()).reason).toBe('sin_cuota')

    expect((await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'mensaje_libre' }
    })).status()).toBe(400)

    const raw = `frase-${Date.now()}-no-copiar`
    const incoming = webhookBody(`wamid.free.${Date.now()}`, phoneNumberId, raw)
    expect((await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(incoming) },
      data: incoming
    })).ok()).toBeTruthy()
    const summary = await (await request.get(
      `${API_BASE}/notifications/summary/user/${scenario.adminUserId}/condominium/${scenario.condominiumId}?recentCount=8`,
      { headers: adminHeaders }
    )).json()
    const recent = JSON.stringify(summary.recentNotifications ?? summary.RecentNotifications ?? [])
    expect(recent).toContain('Mensaje de WhatsApp')
    expect(recent).toContain('Un residente respondió por WhatsApp.')
    expect(recent).not.toContain(raw)
    const inbox = await request.get(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/inbox`, { headers: adminHeaders })
    expect(inbox.ok()).toBeTruthy()
    const inboxBody = JSON.stringify(await inbox.json())
    expect(inboxBody).toContain(raw)
    expect(inboxBody).toContain('"fromLast4":"5678"')
    expect(inboxBody).not.toContain('525512345678')
    expect((await request.get(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/inbox`, { headers: residentHeaders })).status()).toBe(403)

    const stop = webhookBody(`wamid.stop.${Date.now()}`, phoneNumberId, 'STOP')
    expect((await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(stop) },
      data: stop
    })).ok()).toBeTruthy()
    const afterStop = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: {
        chargeId: await createCharge(request, adminHeaders, scenario.condominiumId, scenario.unitId, resident.userId),
        template: 'bloqueo_amenidades'
      }
    })
    expect((await afterStop.json()).reason).toBe('sin_consentimiento')

    expect((await request.delete(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/session`, { headers: adminHeaders })).ok()).toBeTruthy()
    expect((await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: residentHeaders,
      data: { condominiumId: scenario.condominiumId, scope: 'resident', source: 'app', accepted: true }
    })).ok()).toBeTruthy()
    const withoutLine = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: {
        chargeId: await createCharge(request, adminHeaders, scenario.condominiumId, scenario.unitId, resident.userId),
        template: 'corte_servicio'
      }
    })
    expect((await withoutLine.json()).reason).toBe('sin_linea')

    expect((await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: adminHeaders,
      data: { condominiumId: scenario.condominiumId, scope: 'platform', source: 'panel', accepted: true }
    })).ok()).toBeTruthy()
    const platformNotice = await request.post(`${API_BASE}/platform/whatsapp/notices`, {
      headers: platformHeaders,
      data: { condominiumId: scenario.condominiumId, noticeCode: 'suscripcion_por_vencer' }
    })
    expect(platformNotice.ok()).toBeTruthy()
    const platformBody = await platformNotice.json()
    expect(platformBody.status).toBe('queued')
    await dispatchUntilSent(request, platformHeaders, platformHeaders, scenario.condominiumId, platformBody.outboxId, true)
    expect(readWhatsappCapture(platformBody.outboxId)?.templateName).toBe('aviso_plataforma')
    expect(readWhatsappCapture(platformBody.outboxId)?.lineKind).toBe('platform')
  })

  test('el barrido diario encola la cobranza y no reenvía si falta la línea', async ({ request }) => {
    test.setTimeout(120000)
    const platform = await loginAPI(request, 'superadmin@novaresidence.com', 'Pass123.')
    const platformHeaders = { Authorization: `Bearer ${platform.token}` }
    const mode = await request.get(`${API_BASE}/dev/whatsapp/mode`, { headers: platformHeaders })
    const flags = await mode.json()
    expect(flags.capture).toBeTruthy()
    expect(flags.sendingDisabled).toBeTruthy()

    const scenario = await createAdminCondominiumScenario(request, 'channel.sweep')
    const resident = await createResidentAccount(request, scenario.superToken, scenario.unitId, 'channel.sweep.resident')
    const adminHeaders = { Authorization: `Bearer ${scenario.adminToken}` }
    const chargeId = await createCharge(request, adminHeaders, scenario.condominiumId, scenario.unitId, resident.userId)

    expect((await request.post(`${API_BASE}/dev/whatsapp/sweep`, { headers: platformHeaders })).ok()).toBeTruthy()
    const untouched = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'cobranza_vencida' }
    })
    expect((await untouched.json()).status).not.toBe('deduped')

    const phoneNumberId = `7${Date.now()}`
    expect((await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/session`, {
      headers: adminHeaders,
      data: sessionBody(phoneNumberId)
    })).ok()).toBeTruthy()
    expect((await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: { Authorization: `Bearer ${resident.token}` },
      data: { condominiumId: scenario.condominiumId, scope: 'resident', source: 'app', accepted: true }
    })).ok()).toBeTruthy()

    const sweep = await request.post(`${API_BASE}/dev/whatsapp/sweep`, { headers: platformHeaders })
    expect(sweep.ok()).toBeTruthy()
    const again = await request.post(`${API_BASE}/condominiums/${scenario.condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'cobranza_vencida' }
    })
    const againBody = await again.json()
    expect(againBody.status).toBe('deduped')
    await dispatchUntilSent(request, platformHeaders, adminHeaders, scenario.condominiumId, againBody.outboxId)
    expect(readWhatsappCapture(againBody.outboxId)?.templateName).toBe('cobranza_vencida')
  })
})

function sessionBody(phoneNumberId: string) {
  return {
    wabaId: `8${Date.now()}`,
    phoneNumberId,
    displayPhone: '5510001188',
    accessToken: 'local-channel-token-not-a-meta-secret'
  }
}

function webhookBody(id: string, phoneNumberId: string, text: string) {
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{
      changes: [{
        value: {
          messaging_product: 'whatsapp',
          metadata: { phone_number_id: phoneNumberId },
          messages: [{ from: '525512345678', id, type: 'text', text: { body: text } }]
        }
      }]
    }]
  })
}

async function createCharge(
  request: APIRequestContext,
  headers: Record<string, string>,
  condominiumId: string,
  unitId: string,
  residentUserId: string
) {
  const response = await request.post(`${API_BASE}/billing/charges`, {
    headers,
    data: {
      condominiumId,
      unitId,
      concept: `Aviso canal ${Date.now()}`,
      feeType: 0,
      amount: 640,
      dueDate: new Date(Date.now() - 86_400_000).toISOString(),
      billingPeriodMonth: new Date().getMonth() + 1,
      billingPeriodYear: new Date().getFullYear(),
      residentId: residentUserId,
      applyLateFee: false
    }
  })
  expect(response.ok()).toBeTruthy()
  const payload = await response.json()
  return typeof payload === 'string' ? payload : String(payload.id ?? payload.Id)
}

async function dispatch(request: APIRequestContext, platformHeaders: Record<string, string>) {
  expect((await request.post(`${API_BASE}/dev/whatsapp/dispatch`, { headers: platformHeaders })).ok()).toBeTruthy()
}

async function dispatchUntilSent(
  request: APIRequestContext,
  platformHeaders: Record<string, string>,
  readerHeaders: Record<string, string>,
  condominiumId: string,
  outboxId: string,
  platformLine = false
) {
  for (let attempt = 0; attempt < 8; attempt++) {
    await dispatch(request, platformHeaders)
    const path = platformLine
      ? `${API_BASE}/platform/whatsapp/outbox/${outboxId}`
      : `${API_BASE}/condominiums/${condominiumId}/whatsapp/outbox/${outboxId}`
    const view = await request.get(path, { headers: readerHeaders })
    if (view.ok() && (await view.json()).status === 'Sent')
      return
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  throw new Error(`El envío ${outboxId} no quedó Sent`)
}
