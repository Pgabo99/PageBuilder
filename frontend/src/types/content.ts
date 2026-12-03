import type { PageTheme, WebsitePalette } from '@/utils/themes'

export type PublishStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export interface Website {
  id: number
  name: string
  slug: string
  publish_status: PublishStatus | null
  published_at: string | null
  published_url: string | null
  publish_error: string | null
  accent_color: string | null
  page_theme: PageTheme | null
  palette: WebsitePalette | null
  created_at: string
  updated_at: string
}

export interface WebsitePayload {
  name: string
  slug: string
  accent_color: string | null
  page_theme: PageTheme | null
  palette: WebsitePalette | null
}

/** A címsor megjelenési mérete; az üres érték a szemantikus szinthez igazodó alapméret. */
export type HeadingSize = 'small' | 'medium' | 'large' | 'xlarge'
export type HeadingAlign = 'left' | 'center' | 'right'
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6

/** A publikált oldalon oldalbetöltéskor lejátszott belépési animáció (a lábléc kivételével minden komponensen); üres: nincs. */
/** Az animáció indítása: oldalbetöltéskor (alapértelmezett) vagy amikor az elem láthatóvá válik. */
export type AnimationTrigger = 'load' | 'scroll'

export type EntranceAnimation = 'fade-in' | 'slide-up' | 'slide-left' | 'slide-right' | 'scale-in'

export interface HeadingComponent {
  id: string
  type: 'heading'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  text: string
  /** Szemantikus szint (a dokumentumszerkezet), a megjelenéstől függetlenül. */
  level: HeadingLevel
  size?: HeadingSize | null
  align?: HeadingAlign | null
  /** Az engedélyezett ikonkészlet egy neve (`utils/icons.ts`); üres: nincs ikon. */
  icon?: string | null
}

/** `markdown`: formázott szöveg (félkövér, dőlt, listák, link); az üres érték a sima szöveg (a régi komponensek). */
export type TextFormat = 'markdown'

export interface TextComponent {
  id: string
  type: 'text'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  text: string
  format?: TextFormat | null
}

/** A gomb megjelenése; az üres érték a jelenlegi (kitöltött, közepes, balra igazított, kissé lekerekített) megjelenés. */
export type ButtonStyle = 'filled' | 'outline' | 'soft' | 'link'
export type ButtonSize = 'small' | 'medium' | 'large'
export type ButtonAlign = 'left' | 'center' | 'right'
export type ButtonRadius = 'none' | 'small' | 'medium' | 'full'

export interface ButtonComponent {
  id: string
  type: 'button'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  label: string
  url: string
  style?: ButtonStyle | null
  size?: ButtonSize | null
  align?: ButtonAlign | null
  radius?: ButtonRadius | null
}

/** A kártya gombja: a felirat és a cél együtt kötelező, vagy mindkettő üres. */
export interface CardItem {
  id: string
  icon?: string | null
  title: string
  text?: string | null
  label?: string | null
  url?: string | null
}

/** A kártyacsoport elrendezése; az üres érték a jelenlegi megjelenés (`CARDS_OPTIONS` az értékekkel és címkékkel). */
export interface CardsLayout {
  columns?: 1 | 2 | 3 | 4 | null
  icon_position?: 'top-left' | 'top-center' | 'left' | 'right' | null
  icon_size?: 'small' | 'medium' | 'large' | null
  text_align?: 'left' | 'center' | 'right' | null
  border?: 'none' | 'thin' | 'thick' | null
  shadow?: 'none' | 'small' | 'medium' | null
  radius?: 'none' | 'small' | 'medium' | 'large' | null
  button_position?: 'left' | 'center' | 'right' | null
  gap?: 'small' | 'medium' | 'large' | null
  padding?: 'small' | 'medium' | 'large' | null
}

export interface CardsComponent extends CardsLayout {
  id: string
  type: 'cards'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  cards: CardItem[]
}

/** Egy becsukható rész: a cím és a szöveg is kötelező. */
export interface AccordionItem {
  id: string
  title: string
  text: string
  icon?: string | null
  /** Alapból nyitott rész. */
  open?: boolean
  /** Beágyazott komponensek (egy szint: konténer, accordion és lábléc nélkül). */
  components?: PageComponent[] | null
}

/** Az elválasztó vonal megjelenése; az üres érték a vékony, folytonos, keretszínű vonal. */
export interface DividerComponent {
  id: string
  type: 'divider'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  thickness?: 'thin' | 'medium' | 'thick' | null
  style?: 'solid' | 'dashed' | 'dotted' | null
  color?: 'border' | 'text' | 'accent' | null
}

/** Függőleges térköz; a magasság rem-ben, egész szám (`MIN_SPACER_HEIGHT`–`MAX_SPACER_HEIGHT`). */
export interface SpacerComponent {
  id: string
  type: 'spacer'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  height: number
}

export type AlertVariant = 'info' | 'success' | 'warning' | 'error'

/** Értesítődoboz: a típus és a szöveg kötelező, a cím és az ikon opcionális. */
export interface AlertComponent {
  id: string
  type: 'alert'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  variant: AlertVariant
  title?: string | null
  text: string
  icon?: string | null
}

/** Idézet: a szöveg kötelező; a szerző és a forrás opcionális, a forrás linkje csak a forrás szövegével együtt adható meg. */
export interface QuoteComponent {
  id: string
  type: 'quote'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  text: string
  author?: string | null
  source?: string | null
  source_url?: string | null
}

/** Egy statisztika: az érték (szövegként) és a megnevezés kötelező, az ikon, az előtag és az utótag opcionális. */
export interface StatItem {
  id: string
  icon?: string | null
  value: string
  label: string
  prefix?: string | null
  suffix?: string | null
}

export interface StatsComponent {
  id: string
  type: 'stats'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  items: StatItem[]
}

export type SocialPlatform =
  'facebook' | 'instagram' | 'twitter' | 'linkedin' | 'youtube' | 'github' | 'twitch' | 'gitlab'

/** Egy közösségi hivatkozás: a platform (márkaikon) és a link is kötelező. */
export interface SocialItem {
  id: string
  platform: SocialPlatform
  url: string
}

export interface SocialComponent {
  id: string
  type: 'social'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  items: SocialItem[]
}

/** A lábléc linkje: a felirat és a cél is kötelező. */
export interface FooterLink {
  id: string
  label: string
  url: string
}

/** Oldalszintű lábléc (oldalanként legfeljebb egy); a publikált oldalon mindig a tartalom után jelenik meg. */
export interface FooterComponent {
  id: string
  type: 'footer'
  copyright?: string | null
  links?: FooterLink[] | null
  email?: string | null
  phone?: string | null
  address?: string | null
}

export interface AccordionComponent {
  id: string
  type: 'accordion'
  /** Egyszerre egy rész lehet nyitva. */
  exclusive?: boolean
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  items: AccordionItem[]
}

/** Egy oszlop a konténerben; az elemei közt oszlopkonténer és lábléc nem lehet (egy beágyazási szint). */
export interface ColumnsColumn {
  id: string
  items: PageComponent[]
}

export interface ColumnsComponent {
  id: string
  type: 'columns'
  animation?: EntranceAnimation | null
  animation_trigger?: AnimationTrigger | null
  columns: ColumnsColumn[]
}

export type PageComponent =
  | HeadingComponent
  | TextComponent
  | ButtonComponent
  | CardsComponent
  | AccordionComponent
  | DividerComponent
  | SpacerComponent
  | AlertComponent
  | QuoteComponent
  | StatsComponent
  | SocialComponent
  | FooterComponent
  | ColumnsComponent
export type ComponentType = PageComponent['type']

export interface Page {
  id: number
  website_id: number
  title: string
  slug: string
  position: number
  content: PageComponent[]
  created_at: string
  updated_at: string
}

export interface PagePayload {
  title: string
  slug: string
  content: PageComponent[]
}
