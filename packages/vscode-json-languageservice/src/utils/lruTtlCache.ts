/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export interface CacheParameters {
    maxEntries: number;
    cleanupIntervalTimeInSec?: number
}

/**
 * A cache that bounds its size using an LRU eviction strategy and optionally
 * expires entries that have not been accessed for a configurable amount of time.
 *
 * The cache does not know how its values are produced: callers add or refresh
 * items explicitly via {@link set} and can read them via {@link get}.
 */
export class LruTtlCache<K, V> {

    private readonly items = new Map<K, { value: V; lastAccessed: number }>();
    private readonly cleanupInterval?: NodeJS.Timeout;

    /**
     * 
     * @param maxEntries Maximum number of entries kept. The least recently used entry is evicted when exceeded.
     * @param cleanupIntervalTimeInSec Interval, in seconds, at which entries that were not touched for that long are dropped. Use `0` to disable TTL based cleanup.
     */
    constructor(
        private readonly parameters: CacheParameters
    ) {
        const cleanupIntervalTimeInSec = parameters.cleanupIntervalTimeInSec ?? 0;
        if (cleanupIntervalTimeInSec > 0) {
            const intervalInMs = cleanupIntervalTimeInSec * 1000;
            this.cleanupInterval = setInterval(() => this.cleanup(intervalInMs), intervalInMs);
        }
    }

    /** Removes all elements from the cache. */
    clear(): void {
        this.items.clear();
    }

    /** Removes `key` from the cache. Returns `true` when an entry was removed. */
    delete(key: K): boolean {
        return this.items.delete(key);
    }

    /**
     * Returns the cached value for `key`, marking it as recently used.
     * Returns `undefined` when the key is not (or no longer) cached.
     */
    get(key: K): V | undefined {
        const item = this.items.get(key);
        if (!item) {
            return undefined;
        }
        item.lastAccessed = Date.now();
        return item.value;
    }

    /** Returns `true` when `key` is present, without affecting its recency. */
    has(key: K): boolean {
        return this.items.has(key);
    }

    /**
     * Adds `value` for `key`, refreshing its recency and evicting the least
     * recently used entry when the cache exceeds its maximum size.
     */
    set(key: K, value: V): this {
        this.items.set(key, { value, lastAccessed: Date.now() });
        this.evictIfNeeded();
        return this;
    }

    /** The number of entries currently held by the cache. */
    get size(): number {
        return this.items.size;
    }

    /** Removes all entries and stops the TTL cleanup timer. */
    dispose(): void {
        if (this.cleanupInterval !== undefined) {
            clearInterval(this.cleanupInterval);
        }
        this.items.clear();
    }

    /**
     * Executes a provided function once per each key/value pair in the cache.
     */
    foreach(action: (value: V, key: K) => void): void {
        this.items.forEach((v, k) => action(v.value, k));
    }

    private evictIfNeeded(): void {
        if (this.items.size <= this.parameters.maxEntries) {
            return;
        }
        let oldestKey: K | undefined = undefined;
        let oldestTime = Number.MAX_VALUE;
        for (const [key, item] of this.items) {
            if (item.lastAccessed < oldestTime) {
                oldestKey = key;
                oldestTime = item.lastAccessed;
            }
        }
        if (oldestKey !== undefined) {
            this.items.delete(oldestKey);
        }
    }

    private cleanup(intervalInMs: number): void {
        const cutoffTime = Date.now() - intervalInMs;
        for (const [key, item] of this.items) {
            if (item.lastAccessed < cutoffTime) {
                this.items.delete(key);
            }
        }
    }
}