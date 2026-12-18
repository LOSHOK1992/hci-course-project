import { describe, expect, it } from 'vitest'
import { clothingAdvice, weatherDescription, weatherTime } from '../../src/domain/weather'
import type { WeatherSnapshot } from '../../src/domain/weather'

const current: WeatherSnapshot = {
  time: '2026-12-18T19:00',
  temperature: 8,
  apparentTemperature: 4,
  code: 61,
  precipitation: 0.4,
  windSpeed: 32,
}

describe('campus weather guidance', () => {
  it('translates current conditions into local clothing and rain guidance', () => {
    expect(weatherDescription(current.code)).toBe('小雨')
    expect(clothingAdvice(current)).toContain('厚外套')
    expect(clothingAdvice(current)).toContain('带伞')
    expect(clothingAdvice(current)).toContain('防风层')
  })

  it('handles warm, dry conditions and unknown weather codes', () => {
    expect(
      clothingAdvice({
        ...current,
        apparentTemperature: 29,
        code: 0,
        precipitation: 0,
        windSpeed: 6,
      }),
    ).toContain('短袖')
    expect(weatherDescription(999)).toBe('天气情况未知')
    expect(weatherTime('2026-12-18T09:35')).toBe('09:35')
  })
})
