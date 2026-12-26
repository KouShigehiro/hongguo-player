import type { HongguoApi } from '@shared/types'

declare global {
  interface Window {
    hongguo: HongguoApi
  }
}

export {}
