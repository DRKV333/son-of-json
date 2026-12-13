/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { TextDocument } from './jsonLanguageTypes.js';
import { JSONDocument, parse } from './parser/jsonParser.js';
import { CacheConfiguration } from './utils/cacheConfiguration.js';
import { LruTtlCache } from './utils/lruTtlCache.js';

interface CacheEntry {
	version: number;
	languageId: string;
	languageModel: JSONDocument;
}

/**
 * Caches parsed language models per document, bounded by an LRU/TTL cache:
 * a cached model is reused while the document keeps the same version and
 * language id, and is re-parsed otherwise.
 */
export class LanguageModelCache {

	private readonly cache = new LruTtlCache<string, CacheEntry>(CacheConfiguration.LanguageModel);

	get(document: TextDocument): JSONDocument {
		const version = document.version;
		const languageId = document.languageId;
		const cached = this.cache.get(document.uri);
		if (cached && cached.version === version && cached.languageId === languageId) {
			return cached.languageModel;
		}
		const languageModel = parse(document, { collectComments: true });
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
