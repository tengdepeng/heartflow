// ============================================================
// 世界生命系统 · 模块出口
// 蓝图：世界级生命系统 — 昼夜/天气/传承
// ============================================================

// ---- 昼夜循环 ----
export { useDayNightCycle, getCurrentDayPhase, DAY_PHASES } from './day-night-cycle'
export type { DayPhase, DayPhaseInfo } from './day-night-cycle'

// ---- 天气系统 ----
export { useWeather, WEATHER_TYPES } from './weather-system'
export type { WeatherType, WeatherInfo } from './weather-system'

// ---- 节气气候参考（本地历法推演，默认开可关，采纳须用户主动）----
export { useSeasonalWeatherHint, SEASONAL_HINT_ON_KEY } from './use-seasonal-weather-hint'
export type { SeasonalWeatherHint } from './use-seasonal-weather-hint'

// ---- 世界传承 ----
export { useWorldLegacy } from './world-legacy'
export type { WorldGeneration, WorldLegacy } from './world-legacy'