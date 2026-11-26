import { describe, expect, it } from 'vitest'
import { formatBytes, formatDate, formatYears, humanize, scoreTone } from './format'

describe('scoreTone', () => {
  it('maps score bands to colours', () => {
    expect(scoreTone(90).bar).toBe('bg-emerald-500')
    expect(scoreTone(75).bar).toBe('bg-emerald-500')
    expect(scoreTone(60).bar).toBe('bg-brand-500')
    expect(scoreTone(35).bar).toBe('bg-amber-500')
    expect(scoreTone(10).bar).toBe('bg-red-400')
  })
  it('treats missing scores as neutral, not zero', () => {
    expect(scoreTone(null).bar).toBe('bg-slate-300')
    expect(scoreTone(undefined).bar).toBe('bg-slate-300')
  })
})

describe('formatYears', () => {
  it('says Unknown instead of guessing', () => {
    expect(formatYears(null)).toBe('Unknown')
    expect(formatYears(undefined)).toBe('Unknown')
  })
  it('pluralises', () => {
    expect(formatYears(1)).toBe('1 yr')
    expect(formatYears(3.5)).toBe('3.5 yrs')
    expect(formatYears(0)).toBe('0 yrs')
  })
})

describe('formatDate', () => {
  it('treats naive API timestamps as UTC', () => {
    const naive = formatDate('2026-01-15T23:30:00')
    const utc = formatDate('2026-01-15T23:30:00Z')
    expect(naive).toBe(utc)
  })
  it('handles empty and invalid values', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDate('not-a-date')).toBe('—')
  })
})

describe('misc helpers', () => {
  it('humanizes enum values', () => {
    expect(humanize('no_show')).toBe('No Show')
    expect(humanize('full_time')).toBe('Full Time')
    expect(humanize('')).toBe('')
  })
  it('formats file sizes', () => {
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB')
  })
})
