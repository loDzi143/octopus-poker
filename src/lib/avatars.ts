const modules = import.meta.glob('../assets/avatars/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export interface AvatarPreset {
  id: string
  label: string
  src: string
}

const LABELS: Record<string, string> = {
  octo: 'Осьминог',
  jelly: 'Медуза',
  puffer: 'Фугу',
  narwhal: 'Нарвал',
  seahorse: 'Морской конёк',
  star: 'Морская звезда',
  angler: 'Удильщик',
  manta: 'Манта',
  crab: 'Краб',
  nautilus: 'Наутилус',
  axolotl: 'Аксолотль',
  squid: 'Кальмар',
  urchin: 'Ёж',
  coral: 'Коралл',
  turtle: 'Черепаха',
  bubble: 'Пузырь',
  shrimp: 'Креветка',
  clam: 'Ракушка',
  eel: 'Угорь',
  whale: 'Кит',
  cyclops: 'Циклоп',
  'octo-teal': 'Бирюзовый осьминог',
}

export const AVATAR_PRESETS: AvatarPreset[] = Object.entries(modules)
  .map(([path, src]) => {
    const id = path.split('/').pop()!.replace('.svg', '')
    return { id, label: LABELS[id] ?? id, src }
  })
  .sort((a, b) => Object.keys(LABELS).indexOf(a.id) - Object.keys(LABELS).indexOf(b.id))

export const PRESET_IDS = AVATAR_PRESETS.map((a) => a.id)

/** Avatars are stored as `preset:<id>` or as an absolute/data URL for uploaded images. */
export function resolveAvatar(avatar: string): string {
  if (avatar.startsWith('preset:')) {
    const preset = AVATAR_PRESETS.find((a) => a.id === avatar.slice(7))
    return preset?.src ?? AVATAR_PRESETS[0].src
  }
  return avatar
}

export function pickAvatar(taken: string[]): string {
  const used = new Set(taken)
  const free = PRESET_IDS.filter((id) => !used.has(`preset:${id}`))
  const pool = free.length ? free : PRESET_IDS
  return `preset:${pool[Math.floor(Math.random() * pool.length)]}`
}
