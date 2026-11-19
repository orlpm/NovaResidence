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

var deleted = post('/auth/login', {
  email: 'e2e-borrar@novaresidence.com',
  password: password
})
if (deleted.status == 200) {
  throw new Error('La cuenta borrada todavía puede entrar')
}

var resident = post('/auth/login', {
  email: 'resident@novaresidence.com',
  password: password
})
if (resident.status != 200) {
  throw new Error('La cuenta demo de Javier ya no entra: ' + resident.status)
}

var superadmin = post('/auth/login', {
  email: 'superadmin@novaresidence.com',
  password: password
})
if (superadmin.status != 200) {
  throw new Error('La cuenta demo de SuperAdmin ya no entra: ' + superadmin.status)
}

var superBody = json(superadmin.body)
var token = superBody.accessToken || superBody.AccessToken
var blocked = post('/account/delete', {
  password: password,
  confirmation: 'ELIMINAR'
}, token)
if (blocked.status != 409) {
  throw new Error('El SuperAdmin no quedó protegido: ' + blocked.status)
}

output.verified = 'true'
