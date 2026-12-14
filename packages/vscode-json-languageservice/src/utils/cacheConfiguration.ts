import { CacheParameters } from "./lruTtlCache.js";

export namespace CacheConfiguration {
    export const LanguageModel: CacheParameters = {
        maxEntries: 10,
        cleanupIntervalTimeInSec: 60
    }

    export const SchemaAssociations: CacheParameters = {
        maxEntries: 30,
        cleanupIntervalTimeInSec: 5 * 60
    }

    export const SchemaDirectory: CacheParameters = {
        maxEntries: 10,
        cleanupIntervalTimeInSec: 5 * 60
    }
}