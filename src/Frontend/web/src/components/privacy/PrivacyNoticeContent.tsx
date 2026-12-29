import type { PrivacyNotice } from '../../lib/privacyService'
import { privacyThemes, type PrivacyFamily } from './privacyTheme'

export default function PrivacyNoticeContent({ notice, family = 'admin' }: { notice: PrivacyNotice; family?: PrivacyFamily }) {
  const theme = privacyThemes[family]
  return (
    <div className="space-y-6">
      {notice.sections.map((section) => (
        <section key={section.title} className="space-y-2">
          <h2 className={`text-lg font-semibold ${theme.title}`}>{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className={`text-sm leading-6 ${theme.body}`}>{paragraph}</p>
          ))}
          {section.items.length > 0 && (
            <ul className={`list-disc space-y-1 pl-5 text-sm leading-6 ${theme.body}`}>
              {section.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
