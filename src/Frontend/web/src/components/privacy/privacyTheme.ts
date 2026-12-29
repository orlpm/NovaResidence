export type PrivacyFamily = 'admin' | 'resident' | 'superadmin'

export function privacyFamilyFor(role?: string): PrivacyFamily {
  if (role === 'superadmin') return 'superadmin'
  if (role === 'resident') return 'resident'
  return 'admin'
}

export const privacyThemes = {
  admin: {
    panel: 'bg-white dark:bg-gray-800 rounded-2xl',
    box: 'bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl',
    title: 'text-gray-900 dark:text-white',
    body: 'text-gray-700 dark:text-gray-300',
    muted: 'text-gray-500 dark:text-gray-400',
    input: 'w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent',
    primary: 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white rounded-xl font-medium shadow-lg shadow-sky-500/25 hover:shadow-sky-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed',
    secondary: 'px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors'
  },
  resident: {
    panel: 'bg-white dark:bg-neutral-800 rounded-2xl',
    box: 'bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl',
    title: 'text-neutral-900 dark:text-white',
    body: 'text-neutral-700 dark:text-neutral-300',
    muted: 'text-neutral-500 dark:text-neutral-400',
    input: 'w-full px-4 py-2 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent',
    primary: 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-brand text-white rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed',
    secondary: 'px-4 py-2.5 bg-neutral-100 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-xl font-medium hover:bg-neutral-200 dark:hover:bg-neutral-600 transition-colors'
  },
  superadmin: {
    panel: 'bg-gray-800 rounded-xl border border-gray-700',
    box: 'bg-gray-900 border border-gray-700 rounded-xl',
    title: 'text-white',
    body: 'text-gray-300',
    muted: 'text-gray-400',
    input: 'w-full px-4 py-2 border border-gray-600 rounded-lg bg-gray-900 text-white focus:ring-2 focus:ring-purple-500 focus:border-transparent',
    primary: 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed',
    secondary: 'px-4 py-2.5 bg-gray-700 text-gray-300 rounded-lg font-medium hover:bg-gray-600 transition-colors'
  }
} as const
