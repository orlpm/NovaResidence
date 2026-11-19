import { expect, test } from '@playwright/test'
import { API_BASE, loginAPI, unwrapData } from './helpers/auth'
import { clearWhatsappQuota } from './helpers/sql'
import { readWhatsappCapture, signWebhook, webhookVerifyToken } from './helpers/whatsapp-outbox'

const PASSWORD = 'Pass123.'

test.describe.serial('WhatsApp local', () => {
  test('administrador, residente y DomusCond', async ({ request }) => {
    test.setTimeout(120000)
    const admin = await loginAPI(request, 'admin@novaresidence.com', PASSWORD)
    const resident = await loginAPI(request, 'resident2@novaresidence.com', PASSWORD)
    const platform = await loginAPI(request, 'superadmin@novaresidence.com', PASSWORD)
    const adminHeaders = { Authorization: `Bearer ${admin.token}` }
    const residentHeaders = { Authorization: `Bearer ${resident.token}` }
    const platformHeaders = { Authorization: `Bearer ${platform.token}` }

    const mode = await request.get(`${API_BASE}/dev/whatsapp/mode`, { headers: platformHeaders })
    expect(mode.ok()).toBeTruthy()
    const flags = await mode.json()
    expect(flags.capture).toBeTruthy()
    expect(flags.sendingDisabled).toBeTruthy()

    const condos = unwrapData<Array<{ id: string }>>(await (await request.get(
      `${API_BASE}/condominiums/user/${admin.userId}`,
      { headers: adminHeaders }
    )).json())
    const condominiumId = condos[0].id
    await clearWhatsappQuota(condominiumId)
    await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: residentHeaders,
      data: { condominiumId, scope: 'resident', source: 'app', accepted: false }
    })

    const forbidden = await request.post(`${API_BASE}/condominiums/${condominiumId}/whatsapp/session`, {
      headers: residentHeaders,
      data: sessionBody()
    })
    expect(forbidden.status()).toBe(403)

    const verify = await request.get(`${API_BASE}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(webhookVerifyToken())}&hub.challenge=123456`)
    expect(verify.ok()).toBeTruthy()
    expect(await verify.text()).toBe('123456')

    const badSignature = await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': 'sha256=0000' },
      data: { object: 'whatsapp_business_account' }
    })
    expect(badSignature.status()).toBe(401)

    const residents = unwrapData<Array<{ id: string; email: string; unitId: string; unitNumber: string }>>(
      await (await request.get(`${API_BASE}/residents/condominium/${condominiumId}`, { headers: adminHeaders })).json()
    )
    const carla = residents.find(item => item.email === 'resident2@novaresidence.com')
    expect(carla).toBeTruthy()

    const createdCharge = await request.post(`${API_BASE}/billing/charges`, {
      headers: adminHeaders,
      data: {
        condominiumId,
        unitId: carla!.unitId,
        concept: `Cobranza WhatsApp ${Date.now()}`,
        feeType: 0,
        amount: 640,
        dueDate: new Date(Date.now() - 86_400_000).toISOString(),
        billingPeriodMonth: new Date().getMonth() + 1,
        billingPeriodYear: new Date().getFullYear(),
        residentId: resident.userId,
        applyLateFee: false
      }
    })
    expect(createdCharge.ok()).toBeTruthy()
    const chargePayload = await createdCharge.json()
    const chargeId = typeof chargePayload === 'string' ? chargePayload : String(chargePayload.id ?? chargePayload.Id)
    const balanceBefore = 640

    const withoutConsent = await request.post(`${API_BASE}/condominiums/${condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'cobranza_vencida' }
    })
    expect(withoutConsent.ok()).toBeTruthy()
    expect((await withoutConsent.json()).status).toBe('rerouted')

    const connected = await request.post(`${API_BASE}/condominiums/${condominiumId}/whatsapp/session`, {
      headers: adminHeaders,
      data: sessionBody()
    })
    expect(connected.ok()).toBeTruthy()
    const connectedBody = await connected.json()
    expect(connectedBody.displayPhoneLast4).toBe('0099')
    expect(JSON.stringify(connectedBody)).not.toContain('local-session-token')

    const consent = await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: residentHeaders,
      data: { condominiumId, scope: 'resident', source: 'app', accepted: true }
    })
    expect(consent.ok()).toBeTruthy()

    const queued = await request.post(`${API_BASE}/condominiums/${condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'cobranza_vencida' }
    })
    expect(queued.ok()).toBeTruthy()
    const queuedBody = await queued.json()
    expect(queuedBody.status).toBe('queued')
    await dispatchUntilSent(request, platformHeaders, adminHeaders, condominiumId, queuedBody.outboxId)
    const captured = readWhatsappCapture(queuedBody.outboxId)
    expect(captured?.templateName).toBe('cobranza_vencida')
    expect(captured?.lineKind).toBe('condo')
    expect(captured?.toLast4).toBe('0006')
    expect(captured?.providerMessageId.startsWith('local-')).toBeTruthy()

    const duplicate = await request.post(`${API_BASE}/condominiums/${condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'cobranza_vencida' }
    })
    const duplicateBody = await duplicate.json()
    expect(duplicateBody.status).toBe('deduped')
    expect(duplicateBody.outboxId).toBe(queuedBody.outboxId)

    const meeting = await request.post(`${API_BASE}/communications/meetings`, {
      headers: adminHeaders,
      data: {
        condominiumId,
        title: 'Asamblea WhatsApp',
        description: 'Confirmacion por WhatsApp',
        type: 0,
        scheduledDate: new Date(Date.now() + 86_400_000).toISOString(),
        requiredQuorumPercentage: 50
      }
    })
    expect(meeting.ok()).toBeTruthy()
    const meetingPayload = await meeting.json()
    const meetingId = typeof meetingPayload === 'string' ? meetingPayload : String(meetingPayload.id ?? meetingPayload.Id ?? meetingPayload)
    const invited = await request.post(`${API_BASE}/communications/meetings/${meetingId}/invite`, {
      headers: adminHeaders,
      data: { unitId: carla!.unitId, residentId: carla!.id, residentName: 'Carla Méndez' }
    })
    expect(invited.ok()).toBeTruthy()

    const unknown = webhookBody('wamid.unknown.' + Date.now(), '999999999999999', 'CONFIRMO')
    const unknownReply = await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(unknown) },
      data: unknown
    })
    expect(unknownReply.ok()).toBeTruthy()
    expect(await attendeeStatus(request, adminHeaders, meetingId)).toBe('Invitado')

    const confirmBody = webhookBody('wamid.confirm.' + Date.now(), '100000000000001', 'CONFIRMO')
    const confirmed = await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(confirmBody) },
      data: confirmBody
    })
    expect(confirmed.ok()).toBeTruthy()
    expect(await attendeeStatus(request, adminHeaders, meetingId)).toBe('Confirmado')

    const replay = await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(confirmBody) },
      data: confirmBody
    })
    expect(replay.ok()).toBeTruthy()

    const visit = await request.post(`${API_BASE}/visits`, {
      headers: residentHeaders,
      data: {
        condominiumId,
        unitId: carla!.unitId,
        requestedById: resident.userId,
        visitorName: 'Visita WhatsApp',
        type: 0,
        expectedArrival: new Date(Date.now() + 3_600_000).toISOString(),
        visitorCount: 1
      }
    })
    expect(visit.ok()).toBeTruthy()
    const visitId = unwrapData<string>(await visit.json())
    const authorizeBody = webhookBody('wamid.visit.' + Date.now(), '100000000000001', 'AUTORIZO')
    expect((await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(authorizeBody) },
      data: authorizeBody
    })).ok()).toBeTruthy()
    const visitAfter = unwrapData<{ status: number }>(await (await request.get(`${API_BASE}/visits/${visitId}`, { headers: residentHeaders })).json())
    expect(visitAfter.status).toBe(1)

    const paidBody = webhookBody('wamid.paid.' + Date.now(), '100000000000001', 'PAGADO')
    expect((await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(paidBody) },
      data: paidBody
    })).ok()).toBeTruthy()
    const chargesAfter = await (await request.get(`${API_BASE}/billing/charges/condominium/${condominiumId}`, { headers: adminHeaders })).json()
    const listAfter = Array.isArray(chargesAfter) ? chargesAfter : unwrapData<Array<Record<string, unknown>>>(chargesAfter)
    const sameCharge = listAfter.find(item => String(item.id ?? item.Id) === chargeId)
    expect(Number(sameCharge?.balance ?? sameCharge?.Balance)).toBe(balanceBefore)

    const optOut = webhookBody('wamid.baja.' + Date.now(), '100000000000001', 'BAJA')
    expect((await request.post(`${API_BASE}/webhooks/whatsapp`, {
      headers: { 'X-Hub-Signature-256': signWebhook(optOut) },
      data: optOut
    })).ok()).toBeTruthy()
    const blocked = await request.post(`${API_BASE}/condominiums/${condominiumId}/whatsapp/notices`, {
      headers: adminHeaders,
      data: { chargeId, template: 'corte_servicio' }
    })
    expect((await blocked.json()).reason).toBe('sin_consentimiento')

    const adminConsent = await request.post(`${API_BASE}/account/whatsapp/consent`, {
      headers: adminHeaders,
      data: { condominiumId, scope: 'platform', source: 'panel', accepted: true }
    })
    expect(adminConsent.ok()).toBeTruthy()
    const platformNotice = await request.post(`${API_BASE}/platform/whatsapp/notices`, {
      headers: platformHeaders,
      data: { condominiumId, noticeCode: 'cuenta_lista' }
    })
    expect(platformNotice.ok()).toBeTruthy()
    const platformBody = await platformNotice.json()
    expect(['queued', 'deduped']).toContain(platformBody.status)
    if (platformBody.status === 'queued') {
      await dispatchUntilSent(request, platformHeaders, platformHeaders, condominiumId, platformBody.outboxId, true)
      const platformCapture = readWhatsappCapture(platformBody.outboxId)
      expect(platformCapture?.templateName).toBe('aviso_plataforma')
      expect(platformCapture?.lineKind).toBe('platform')
      expect(platformCapture?.toLast4).toBe('0002')
    }
  })
})

function sessionBody() {
  return {
    wabaId: '300000000000003',
    phoneNumberId: '100000000000001',
    displayPhone: '5510000099',
    accessToken: 'local-session-token-not-a-meta-secret'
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
          messages: [{ from: '525510000006', id, type: 'text', text: { body: text } }]
        }
      }]
    }]
  })
}

async function attendeeStatus(request: import('@playwright/test').APIRequestContext, headers: Record<string, string>, meetingId: string) {
  const response = await request.get(`${API_BASE}/communications/meetings/${meetingId}`, { headers })
  expect(response.ok()).toBeTruthy()
  const meeting = await response.json()
  const attendees = meeting.attendees ?? meeting.Attendees ?? []
  return attendees[0]?.statusName ?? attendees[0]?.StatusName
}

async function dispatchUntilSent(
  request: import('@playwright/test').APIRequestContext,
  platformHeaders: Record<string, string>,
  readerHeaders: Record<string, string>,
  condominiumId: string,
  outboxId: string,
  platformLine = false
) {
  for (let attempt = 0; attempt < 8; attempt++) {
    await request.post(`${API_BASE}/dev/whatsapp/dispatch`, { headers: platformHeaders })
    const path = platformLine
      ? `${API_BASE}/platform/whatsapp/outbox/${outboxId}`
      : `${API_BASE}/condominiums/${condominiumId}/whatsapp/outbox/${outboxId}`
    const view = await request.get(path, { headers: readerHeaders })
    if (view.ok()) {
      const body = await view.json()
      if (body.status === 'Sent')
        return
    }
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  throw new Error(`El envío ${outboxId} no quedó Sent`)
}
