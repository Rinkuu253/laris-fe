import { Link } from 'react-router-dom'
import { LogoMark } from '../components/brand/Logo'

export function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-page p-6 text-center">
      <LogoMark size={48} />
      <h1 className="m-0 text-2xl font-extrabold">Halaman tidak ditemukan</h1>
      <Link to="/" className="font-semibold">
        Kembali ke kasir
      </Link>
    </div>
  )
}
