export type WeatherSnapshot = {
  time: string
  temperature: number
  apparentTemperature: number
  code: number
  precipitation: number
  windSpeed: number
}

const weatherDescriptions: Record<number, string> = {
  0: '晴',
  1: '大致晴朗',
  2: '局部多云',
  3: '阴',
  45: '有雾',
  48: '有雾凇',
  51: '毛毛雨',
  53: '毛毛雨',
  55: '毛毛雨',
  56: '冻毛毛雨',
  57: '冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '米雪',
  80: '阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '阵雪',
  86: '强阵雪',
  95: '雷雨',
  96: '雷雨伴冰雹',
  99: '雷雨伴冰雹',
}

export function weatherDescription(code: number) {
  return weatherDescriptions[code] ?? '天气情况未知'
}

export function clothingAdvice(weather: WeatherSnapshot) {
  const feelsLike = weather.apparentTemperature
  const clothing =
    feelsLike >= 31
      ? '穿轻薄透气衣物，注意防晒和补水'
      : feelsLike >= 25
        ? '建议短袖等轻薄衣物，户外注意防晒'
        : feelsLike >= 18
          ? '建议长袖或薄外套，早晚按体感增减'
          : feelsLike >= 12
            ? '建议长袖加薄外套'
            : feelsLike >= 5
              ? '建议穿保暖外套，怕冷可加围巾'
              : '建议穿厚外套并注意保暖'
  const wet = weather.precipitation > 0 || (weather.code >= 51 && weather.code <= 86)
  return [
    clothing,
    wet ? '有降水，外出请带伞并留意路面' : '',
    weather.windSpeed >= 30 ? '风较大，可加防风层' : '',
  ]
    .filter(Boolean)
    .join('；')
}

export function weatherTime(time: string) {
  const match = /T(\d{2}:\d{2})/.exec(time)
  return match?.[1] ?? time
}
