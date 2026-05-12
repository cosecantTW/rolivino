import { SUPPORTED_UI_LOCALES, type UiLocale, useI18n } from '../i18n';

const LOCALE_LABEL: Record<UiLocale, string> = {
  'zh-TW': '繁中',
  en: 'EN',
  ja: '日本語',
};

export function Header() {
  const { t, locale, setLocale } = useI18n();
  return (
    <header className="rl-header">
      <div className="rl-header__brand">{t('app.title')}</div>
      <div className="rl-header__locales">
        {SUPPORTED_UI_LOCALES.map((loc) => (
          <button
            key={loc}
            type="button"
            data-active={loc === locale ? 'true' : 'false'}
            onClick={() => setLocale(loc)}
          >
            {LOCALE_LABEL[loc]}
          </button>
        ))}
      </div>
    </header>
  );
}
