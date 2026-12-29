import { Link } from 'react-router-dom'
import { UserCog } from 'lucide-react'

export default function AccountLink({ superadmin = false }: { superadmin?: boolean }) {
  return (
    <Link
      to="/cuenta"
      aria-label="Mi cuenta"
      title="Mi cuenta"
      className={superadmin
        ? 'p-2 rounded-lg text-gray-400 hover:bg-gray-700 hover:text-white'
        : 'p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}
    >
      <UserCog className="w-5 h-5" />
    </Link>
  )
}
