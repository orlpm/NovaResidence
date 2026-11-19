import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const flows = [
  '.maestro/forgot-password.yaml',
  '.maestro/account-privacy.yaml',
  '.maestro/account-delete.yaml',
  '.maestro/resident-home.yaml',
  '.maestro/resident-visits.yaml',
  '.maestro/resident-statement.yaml',
  '.maestro/resident-balance.yaml',
  '.maestro/tenant-home.yaml',
  '.maestro/resident-community.yaml',
  '.maestro/resident-services.yaml',
  '.maestro/dark-mode.yaml',
  '.maestro/security-gate.yaml',
  '.maestro/security-packages.yaml',
  '.maestro/security-rounds.yaml',
  '.maestro/security-invalid-pass.yaml',
  '.maestro/security-expected-visits.yaml',
  '.maestro/field-tasks.yaml',
  '.maestro/maintenance-day.yaml',
  '.maestro/cleaning-tasks.yaml',
  '.maestro/provider-agenda.yaml',
  '.maestro/admin-pocket.yaml',
  '.maestro/admin-directory-search.yaml',
  '.maestro/admin-announcement-template.yaml',
  '.maestro/subadmin-pocket.yaml',
  '.maestro/desktop-console.yaml'
]

function firstExisting(candidates) {
  return candidates.find((candidate) => candidate && existsSync(candidate))
}

const javaHome = firstExisting([
  process.env.JAVA_HOME && existsSync(path.join(process.env.JAVA_HOME, 'bin', 'java.exe'))
    ? process.env.JAVA_HOME
    : '',
  'C:\\tools\\jdk-17'
])

const maestroBin = firstExisting([
  process.env.MAESTRO_BIN,
  'C:\\tools\\maestro\\maestro\\bin\\maestro.bat',
  'C:\\maestro\\bin\\maestro.bat'
])

const androidHome = firstExisting([
  process.env.ANDROID_HOME && existsSync(path.join(process.env.ANDROID_HOME, 'platform-tools', 'adb.exe'))
    ? process.env.ANDROID_HOME
    : '',
  'C:\\tools\\android-sdk'
])

if (!maestroBin) {
  console.error('No se encontró Maestro. Instálalo o define MAESTRO_BIN.')
  process.exit(1)
}

const env = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: '1',
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: '1'
}

if (javaHome) {
  env.JAVA_HOME = javaHome
}

const pathParts = []
if (javaHome) pathParts.push(path.join(javaHome, 'bin'))
if (androidHome && existsSync(path.join(androidHome, 'platform-tools', 'adb.exe'))) {
  env.ANDROID_HOME = androidHome
  env.ANDROID_SDK_ROOT = androidHome
  pathParts.push(path.join(androidHome, 'platform-tools'))
  pathParts.push(path.join(androidHome, 'emulator'))
}
if (pathParts.length > 0) {
  env.PATH = `${pathParts.join(';')};${env.PATH || ''}`
}

function androidDeviceConnected() {
  if (!androidHome) return false
  const adb = path.join(androidHome, 'platform-tools', 'adb.exe')
  if (!existsSync(adb)) return false
  const listed = spawnSync(adb, ['devices'], { encoding: 'utf8' })
  return (listed.stdout || '')
    .split(/\r?\n/)
    .slice(1)
    .some((line) => line.trim().endsWith('\tdevice'))
}

const extraArgs = process.argv.slice(2)
const webArgs = androidDeviceConnected()
  ? []
  : ['-p', 'web', '--headless', '--screen-size', '420x1400']
const args = ['test', ...webArgs, ...(extraArgs.length > 0 ? extraArgs : flows)]
const result = spawnSync(maestroBin, args, {
  cwd: process.cwd(),
  env,
  stdio: 'inherit',
  shell: true
})

process.exit(result.status ?? 1)
