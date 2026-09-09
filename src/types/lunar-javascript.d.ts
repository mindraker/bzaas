/**
 * Minimal typings for the parts of lunar-javascript this app uses. The library
 * ships no declarations; only solar-term-aware pillar resolution is needed here.
 */
declare module "lunar-javascript" {
  export interface SolarInstance {
    toYmdHms(): string;
    getLunar(): LunarInstance;
  }

  export interface JieQiInstance {
    getName(): string;
    getSolar(): SolarInstance;
  }

  export interface EightCharInstance {
    setSect(sect: 1 | 2): void;
    getYear(): string;
    getMonth(): string;
    getDay(): string;
    getTime(): string;
  }

  export interface LunarInstance {
    getSolar(): SolarInstance;
    getEightChar(): EightCharInstance;
    getPrevJie(): JieQiInstance;
    getNextJie(): JieQiInstance;
  }

  export const Solar: {
    fromYmdHms(
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number,
    ): SolarInstance;
  };
}
