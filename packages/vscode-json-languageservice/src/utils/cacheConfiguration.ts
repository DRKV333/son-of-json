import { CacheParameters } from "./lruTtlCache.js";

export namespace CacheConfiguration {
    export const LanguageModel: CacheParameters = {
        maxEntries: 10,
        cleanupIntervalTimeInSec: 60
    }
}