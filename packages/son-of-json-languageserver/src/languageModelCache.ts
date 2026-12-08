/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { TextDocument } from 'vscode-languageserver';
import { LruTtlCache } from './lruTtlCache.js';

interface CacheEntry<T> {
	version: number;
	languageId: string;
	languageModel: T;
}

export interface ILanguageModelCache<T> {
	get(document: TextDocument): T;
	onDocumentRemoved(document: TextDocument): void;
	dispose(): void;
}

/**
 * Caches parsed language models per document, bounded by an LRU/TTL cache:
 * a cached model is reused while the document keeps the same version and
 * language id, and is re-parsed otherwise.
 */
export class LanguageModelCache<T> implements ILanguageModelCache<T> {

	private readonly cache: LruTtlCache<string, CacheEntry<T>>;

	constructor(
		maxEntries: number,
		cleanupIntervalTimeInSec: number,
		private readonly parse: (document: TextDocument) => T
	) {
		this.cache = new LruTtlCache<string, CacheEntry<T>>(
			maxEntries,
			cleanupIntervalTimeInSec
		);
	}

	get(document: TextDocument): T {
		const version = document.version;
		const languageId = document.languageId;
		const cached = this.cache.get(document.uri);
		if (cached && cached.version === version && cached.languageId === languageId) {
			return cached.languageModel;
		}
		const languageModel = this.parse(document);
		this.cache.set(document.uri, { languageModel, version, languageId });
		return languageModel;
	}

	onDocumentRemoved(document: TextDocument): void {
		this.cache.delete(document.uri);
	}

	dispose(): void {
		this.cache.dispose();
	}
}
