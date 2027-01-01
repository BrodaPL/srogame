import { resolveEnglishRuntimeText } from '../english-runtime-text.utils';
import type { TranslationParams } from '../i18n.types';
import type { I18nService } from '../i18n.service';
import { encodeRuntimeText } from '../runtime-text.utils';

export const englishTestI18n = {
  t: (key: string, params?: TranslationParams) =>
    resolveEnglishRuntimeText(encodeRuntimeText(key, params)),
  language: () => 'en',
} as I18nService;

export {
  resolveEnglishRuntimeText,
  resolveEnglishRuntimeTextBlock,
} from '../english-runtime-text.utils';
