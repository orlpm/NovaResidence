import { test, expect } from '@playwright/test'
import { loginAPI, loginUI, registerConfirmedUser, unwrapData } from './helpers/auth'
import { getUserIdByEmail } from './helpers/sql'

const API = process.env.E2E_API_BASE || 'http://localhost:5001/api'

test.describe('Aviso de privacidad', () => {
  test('la portada enlaza el aviso y el aviso incluye lo que pide la ley', async ({ page, request }) => {
    await page.goto('/')
    await expect(page.getByText('500+')).toHaveCount(0)
    await expect(page.getByText('50K+')).toHaveCount(0)
    await expect(page.getByText('1234-5678')).toHaveCount(0)
    await expect(page.getByText('María González')).toHaveCount(0)
    await page.getByRole('link', { name: 'Aviso de privacidad' }).last().click()
    await expect(page).toHaveURL(/\/privacidad$/)
    await expect(page.getByRole('heading', { name: 'Aviso de privacidad' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '1. Responsable del tratamiento' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '7. Derechos ARCO y revocación del consentimiento' })).toBeVisible()

    const notice = await request.get(`${API}/privacy/notice`)
    expect(notice.ok()).toBeTruthy()
    const body = await notice.json()
    expect(body.key).toBe('general')
    expect(body.audience).toBe('all')
    expect(body.version).toBe('1.0')
    expect(body.sections).toHaveLength(10)
    expect(String(body.contentHash)).toHaveLength(64)
  })

  test('el alta muestra el aviso simplificado', async ({ page }) => {
    await page.goto('/auth/register')
    const simplified = page.getByTestId('simplified-privacy-notice')
    await expect(simplified).toBeVisible()
    await expect(simplified).toContainText('No solicitamos datos personales sensibles')
    await expect(simplified.getByRole('link', { name: 'Consulta el aviso de privacidad integral' })).toBeVisible()
  })

  test('cada usuario firma el aviso una vez y la constancia queda guardada', async ({ page, request }) => {
    const user = await registerConfirmedUser(request, { firstName: 'Paula', lastName: 'Rivas' })

    const anonymous = await request.get(`${API}/privacy/status`)
    expect(anonymous.status()).toBe(401)

    await loginUI(page, user.email, user.password, undefined, false)
    const dialog = page.getByRole('dialog', { name: 'Aviso de privacidad' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Leí y acepto el aviso de privacidad, versión 1.0.').check()
    await dialog.getByLabel('Firma con tu nombre completo').fill('Paula Rivas')
    await dialog.getByRole('button', { name: 'Firmar y continuar' }).click()
    await expect(dialog).toHaveCount(0)

    const session = await loginAPI(request, user.email, user.password)
    const status = await request.get(`${API}/privacy/status`, { headers: { Authorization: `Bearer ${session.token}` } })
    expect(status.ok()).toBeTruthy()
    const payload = unwrapData(await status.json())
    expect(payload.accepted).toBe(true)
    expect(payload.acceptance.signerName).toBe('Paula Rivas')
    expect(payload.acceptance.channel).toBe('web')

    await page.goto('/privacidad')
    await expect(page.getByText('Firmado por')).toBeVisible()
    await expect(page.getByRole('strong').filter({ hasText: 'Paula Rivas' })).toBeVisible()

    await page.reload()
    await page.goto('/resident')
    await expect(page.getByRole('dialog', { name: 'Aviso de privacidad' })).toHaveCount(0)

    const userId = await getUserIdByEmail(user.email)
    expect(userId).toBeTruthy()
  })

  test('una firma incompleta se rechaza', async ({ request }) => {
    const user = await registerConfirmedUser(request, { firstName: 'Omar', lastName: 'Luna' })
    const session = await loginAPI(request, user.email, user.password)
    const response = await request.post(`${API}/privacy/accept`, {
      headers: { Authorization: `Bearer ${session.token}` },
      data: {
        noticeKey: 'general',
        version: '1.0',
        accepted: false,
        signerName: 'Omar Luna',
        acceptsSecondaryPurposes: false,
        channel: 'web'
      }
    })
    expect(response.status()).toBe(400)
  })
})
