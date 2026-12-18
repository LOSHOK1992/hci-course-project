import { z } from 'zod'
import type { WeatherSnapshot } from '../domain/weather'

const responseSchema = z.object({
  current: z.object({
    time: z.string().min(1),
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    weather_code: z.number().int(),
    precipitation: z.number().nonnegative(),
    wind_speed_10m: z.number().nonnegative(),
  }),
})

export async function fetchCampusWeather(signal?: AbortSignal): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: '32.031',
    longitude: '118.858',
    current: 'temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m',
    timezone: 'Asia/Shanghai',
  })
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
    cache: 'no-store',
    signal,
  })
  if (!response.ok) throw new Error('Weather service returned HTTP ' + response.status)
  const parsed = responseSchema.safeParse(await response.json())
  if (!parsed.success) throw new Error('Weather service returned an invalid response')
  const current = parsed.data.current
  return {
    time: current.time,
    temperature: current.temperature_2m,
    apparentTemperature: current.apparent_temperature,
    code: current.weather_code,
    precipitation: current.precipitation,
    windSpeed: current.wind_speed_10m,
  }
}

