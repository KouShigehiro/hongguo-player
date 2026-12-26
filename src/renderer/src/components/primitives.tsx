/**
 * 轻量 UI 原语：开关、分段控件、偏好滑杆、标签、设置面板与全局提示。
 * 只依赖设计令牌，不引入第三方组件库。
 */
import type { CSSProperties, ReactNode } from 'react'
import { Check } from 'lucide-react'
import { useAppStore } from '../store'

interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}

export function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch__thumb" />
    </button>
  )
}

interface SegmentedOption<T extends string> {
  value: T
  label: string
}

interface SegmentedProps<T extends string> {
  value: T
  options: ReadonlyArray<SegmentedOption<T>>
  onChange: (value: T) => void
  label: string
  size?: 'sm' | 'md'
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md'
}: SegmentedProps<T>) {
  return (
    <div className={`segmented segmented--${size}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`segmented__item${option.value === value ? ' is-active' : ''}`}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

interface PreferenceSliderProps {
  value: number
  onChange: (value: number) => void
  label: string
  min?: number
  max?: number
  step?: number
  format?: (value: number) => string
}

export function PreferenceSlider({
  value,
  onChange,
  label,
  min = -1,
  max = 1,
  step = 0.05,
  format
}: PreferenceSliderProps) {
  const position = ((value - min) / (max - min)) * 100
  const style = { '--pos': `${position}%` } as CSSProperties
  return (
    <div className="slider">
      <span className="slider__label">{label}</span>
      <input
        className="slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        style={style}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="slider__value">{format ? format(value) : `${Math.round(value * 100)}`}</span>
    </div>
  )
}

interface ChipProps {
  active?: boolean
  onClick: () => void
  children: ReactNode
  tone?: 'default' | 'danger'
}

export function Chip({ active, onClick, children, tone = 'default' }: ChipProps) {
  return (
    <button
      type="button"
      className={`chip${active ? ' is-active' : ''}${tone === 'danger' ? ' chip--danger' : ''}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

interface PanelProps {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  tone?: 'default' | 'flat'
}

export function Panel({ title, description, action, children, tone = 'default' }: PanelProps) {
  return (
    <section className={`panel panel--${tone}`}>
      <header className="panel__head">
        <div className="panel__heading">
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        {action}
      </header>
      <div className="panel__body">{children}</div>
    </section>
  )
}

export function Toast() {
  const toast = useAppStore((state) => state.toast)
  if (!toast) return null
  return (
    <div className="toast" key={toast.id} role="status">
      <span className="toast__icon">
        <Check size={13} strokeWidth={3} />
      </span>
      {toast.text}
    </div>
  )
}
