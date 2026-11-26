/**
 * Until each user's own settings are saved (3R-ii-a-3, migration 0016), the real app reads Ikram's
 * London/NY FX values from here: the top bar's session indicator and the read-only "Your rules"
 * card. This is the second file allowed to read core `templates/` (guard test), and it goes when
 * ii-a-3 loads the user's settings.
 */
import { MIN_R_TEMPLATE, TRADING_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_SOURCES, type TradingSettings } from "@chartemis/core";

export const INTERIM_SETTINGS: TradingSettings = TRADING_TEMPLATE_LONDON_NY;
export const INTERIM_SOURCES = TRADING_TEMPLATE_SOURCES;
export const INTERIM_MIN_R = MIN_R_TEMPLATE;
