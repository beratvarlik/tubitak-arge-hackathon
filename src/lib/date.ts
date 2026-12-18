import { format, formatDistanceToNowStrict } from 'date-fns'
import { tr } from 'date-fns/locale'

export const formatTime = (d: Date | string) => format(new Date(d), 'HH:mm', { locale: tr })

export const formatDay = (d: Date | string) => format(new Date(d), 'd MMMM EEEE', { locale: tr })

/** "12 sn önce", "3 dk önce" */
export const timeAgo = (d: Date | string) =>
  formatDistanceToNowStrict(new Date(d), { locale: tr, addSuffix: true })
