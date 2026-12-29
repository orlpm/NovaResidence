import { defineConfig, devices } from '@playwright/test';

const remoteBaseUrl = process.env.E2E_BASE_URL;
const isRemote = Boolean(remoteBaseUrl);
const sqlitePath = process.env.E2E_SQLITE_PATH;
const apiCommand = sqlitePath
  ? `dotnet run --project "./src/Backend/NovaResidence.Api/NovaResidence.Api.csproj" --no-launch-profile`
  : 'dotnet run --project "./src/Backend/NovaResidence.Api/NovaResidence.Api.csproj" --urls "http://localhost:5001"';
const apiEnv = sqlitePath
  ? {
      ASPNETCORE_ENVIRONMENT: 'Development',
      ASPNETCORE_URLS: 'http://localhost:5001',
      UseSqlite: 'true',
      ConnectionStrings__DefaultConnection: `Data Source=${sqlitePath}`,
      ConnectionStrings__Postgres: ' ',
      ConnectionStrings__Neon: ' '
    }
  : undefined;

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',
  timeout: isRemote ? 300000 : 60000,
  
  use: {
    baseURL: remoteBaseUrl || 'http://localhost:3001',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: isRemote ? undefined : [
    {
      command: apiCommand,
      cwd: '.',
      url: 'http://localhost:5001/swagger/index.html',
      reuseExistingServer: !sqlitePath,
      env: apiEnv,
      timeout: 240000,
    },
    {
      command: 'npx vite --port 3001',
      cwd: './src/Frontend/web',
      url: 'http://localhost:3001',
      reuseExistingServer: true,
      timeout: 120000,
    },
  ],
});
