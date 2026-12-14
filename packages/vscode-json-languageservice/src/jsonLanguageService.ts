/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { JSONCompletion } from './services/jsonCompletion.js';
import { JSONHover } from './services/jsonHover.js';
import { JSONValidation } from './services/jsonValidation.js';

import { JSONDocumentSymbols } from './services/jsonDocumentSymbols.js';
import { newJSONDocument } from './parser/jsonParser.js';
import { getFoldingRanges } from './services/jsonFolding.js';
import { getSelectionRanges } from './services/jsonSelectionRanges.js';
import { sort } from './utils/sort.js';
import { format } from './utils/format.js';

import {
	ASTNode,
	Color, ColorInformation, ColorPresentation,
	LanguageServiceParams, LanguageSettings, DocumentLanguageSettings,
	FoldingRange, JSONSchema, SelectionRange, FoldingRangesContext, DocumentSymbolsContext, ColorInformationContext as DocumentColorsContext,
	TextDocument,
	Position, CompletionItem, CompletionList, Hover, Range, SymbolInformation, Diagnostic,
	TextEdit, FormattingOptions, DocumentSymbol, DefinitionLink, MatchingSchema, JSONLanguageStatus, SortOptions
} from './jsonLanguageTypes.js';
import { findLinks } from './services/jsonLinks.js';
import { DocumentLink } from 'vscode-languageserver-types';
import { JsonSchemaMappingService } from './services/jsonSchemaMappingService.js';
import { LanguageModelCache } from './languageModelCache.js';
import { LegacySchemaServiceFacade } from './services/legacySchemaServiceFacade.js';
import { JsonSchemaDirectoryService } from './services/jsonSchemaDirectoryService.js';
import { JsonSchemaAssociationService } from './services/jsonSchemaAssociationService.js';

export type JSONDocument = {
	root: ASTNode | undefined;
	getNodeFromOffset(offset: number, includeRightBound?: boolean): ASTNode | undefined;
};
export * from './jsonLanguageTypes.js';

export interface LanguageService {
	configure(settings: LanguageSettings): void;
	doValidation(document: TextDocument, jsonDocument: JSONDocument, documentSettings?: DocumentLanguageSettings, schema?: JSONSchema): PromiseLike<Diagnostic[]>;
	parseJSONDocument(document: TextDocument): JSONDocument;
	removeDocument(document: TextDocument): void;
	newJSONDocument(rootNode: ASTNode | undefined, syntaxDiagnostics?: Diagnostic[], comments?: Range[]): JSONDocument;
	resetSchema(uri: string): boolean;
	getLanguageStatus(document: TextDocument, jsonDocument: JSONDocument): JSONLanguageStatus;
	doResolve(item: CompletionItem): PromiseLike<CompletionItem>;
	doComplete(document: TextDocument, position: Position, doc: JSONDocument): PromiseLike<CompletionList | null>;
	findDocumentSymbols(document: TextDocument, doc: JSONDocument, context?: DocumentSymbolsContext): SymbolInformation[];
	findDocumentSymbols2(document: TextDocument, doc: JSONDocument, context?: DocumentSymbolsContext): DocumentSymbol[];
	findDocumentColors(document: TextDocument, doc: JSONDocument, context?: DocumentColorsContext): PromiseLike<ColorInformation[]>;
	getColorPresentations(document: TextDocument, doc: JSONDocument, color: Color, range: Range): ColorPresentation[];
	doHover(document: TextDocument, position: Position, doc: JSONDocument): PromiseLike<Hover | null>;
	getFoldingRanges(document: TextDocument, context?: FoldingRangesContext): FoldingRange[];
	getSelectionRanges(document: TextDocument, positions: Position[], doc: JSONDocument): SelectionRange[];
	findDefinition(document: TextDocument, position: Position, doc: JSONDocument): PromiseLike<DefinitionLink[]>;
	findLinks(document: TextDocument, doc: JSONDocument): PromiseLike<DocumentLink[]>;
	format(document: TextDocument, range: Range | undefined, options: FormattingOptions): TextEdit[];
	sort(document: TextDocument, options: SortOptions): TextEdit[];
	dispose(): void
}


export function getLanguageService(params: LanguageServiceParams): LanguageService {
	const promise = params.promiseConstructor || Promise;

	const mappingService = new JsonSchemaMappingService(promise, params.schemaRequestService);

	const schemaDirectory = new JsonSchemaDirectoryService(mappingService, params.workspaceContext, promise);
	const schemaAssociation = new JsonSchemaAssociationService();

	const jsonSchemaService = new LegacySchemaServiceFacade(schemaDirectory, schemaAssociation, mappingService, promise, params.workspaceContext);

	const jsonCompletion = new JSONCompletion(jsonSchemaService, params.contributions, promise, params.clientCapabilities);
	const jsonHover = new JSONHover(jsonSchemaService, params.contributions, promise);
	const jsonDocumentSymbols = new JSONDocumentSymbols(jsonSchemaService);
	const jsonValidation = new JSONValidation(jsonSchemaService, promise, mappingService, params.workspaceContext);
	const languageModelCache = new LanguageModelCache();

	return {
		configure: (settings: LanguageSettings) => {
			mappingService.setSchemaConfiguration(settings.schemas ?? []);
			schemaAssociation.setFilePatternAssociations(settings.schemas ?? []);
			jsonValidation.configure(settings);
		},
		resetSchema: schemaDirectory.notifySchemaChanged.bind(schemaDirectory),
		doValidation: jsonValidation.doValidation.bind(jsonValidation),
		getLanguageStatus: jsonValidation.getLanguageStatus.bind(jsonValidation),
		parseJSONDocument: languageModelCache.get.bind(languageModelCache),
		removeDocument: languageModelCache.onDocumentRemoved.bind(languageModelCache),
		newJSONDocument: (root: ASTNode | undefined, diagnostics?: Diagnostic[], comments?: Range[]) => newJSONDocument(root, diagnostics, comments),
		doResolve: jsonCompletion.doResolve.bind(jsonCompletion),
		doComplete: jsonCompletion.doComplete.bind(jsonCompletion),
		findDocumentSymbols: jsonDocumentSymbols.findDocumentSymbols.bind(jsonDocumentSymbols),
		findDocumentSymbols2: jsonDocumentSymbols.findDocumentSymbols2.bind(jsonDocumentSymbols),
		findDocumentColors: jsonDocumentSymbols.findDocumentColors.bind(jsonDocumentSymbols),
		getColorPresentations: jsonDocumentSymbols.getColorPresentations.bind(jsonDocumentSymbols),
		doHover: jsonHover.doHover.bind(jsonHover),
		getFoldingRanges,
		getSelectionRanges,
		findDefinition: () => Promise.resolve([]),
		findLinks,
		format: (document: TextDocument, range: Range | undefined, options: FormattingOptions) => format(document, options, range),
		sort: (document: TextDocument, options: FormattingOptions) => sort(document, options),
		dispose() {
			schemaDirectory.dispose();
			schemaAssociation.dispose();
			languageModelCache.dispose();
		}
	};
}
