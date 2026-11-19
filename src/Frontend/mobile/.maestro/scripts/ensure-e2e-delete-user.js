var email = 'e2e-borrar@novaresidence.com'
var password = 'Pass123.'
var api = 'http://localhost:5001/api'

function post(path, body, token) {
  var headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  return http.request(api + path, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(body)
  })
}

var existing = post('/auth/login', { email: email, password: password })
if (existing.status != 200) {
  var admin = post('/auth/login', { email: 'admin@novaresidence.com', password: password })
  if (admin.status != 200) {
    throw new Error('No se pudo entrar como admin para preparar la cuenta de prueba: ' + admin.status)
  }
  var adminBody = json(admin.body)
  var token = adminBody.accessToken || adminBody.AccessToken
  var created = post('/auth/register', {
    email: email,
    password: password,
    firstName: 'E2E',
    lastName: 'Borrar',
    role: 'Resident'
  }, token)
  if (created.status != 200) {
    throw new Error('No se pudo crear la cuenta de prueba: ' + created.status)
  }
}

output.ready = 'true'
