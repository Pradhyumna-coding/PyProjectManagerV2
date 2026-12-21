import { getAvatarColor } from '../../utils/format'

interface AvatarProps {
  name: string
  size?: number
}

export function Avatar({ name, size = 22 }: AvatarProps) {
  const letter = (name?.trim()[0] || '?').toUpperCase()
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.48)),
        backgroundColor: getAvatarColor(name || 'user'),
      }}
      title={name}
    >
      {letter}
    </span>
  )
}
