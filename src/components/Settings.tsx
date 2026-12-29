import { setLanguage, t, useLanguage, setWeightUnit, useWeightUnit } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

export function Settings() {
  const language = useLanguage();
  const weightUnit = useWeightUnit();
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light');
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: Event) => {
      if (panel.current?.open && !panel.current.contains(event.target as Node)) panel.current.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, []);
  return <details ref={panel} className="language-settings" onKeyDown={event => {
    if (event.key === 'Escape') {
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary')?.focus();
    }
  }}>
    <summary><Icon name="settings" />{t('Réglages')}</summary>
    <div className="language-settings-panel">
      <label htmlFor="app-language">{t('Langue de l’application')}</label>
      <select id="app-language" value={language} onChange={event => setLanguage(event.target.value === 'en' ? 'en' : 'fr')}>
        <option value="fr" lang="fr">Français</option>
        <option value="en" lang="en">English</option>
      </select>
      <p>{t('La langue est mémorisée sur cet appareil.')}</p>
      <label htmlFor="weight-unit">{t('Unité de poids')}</label>
      <select id="weight-unit" value={weightUnit} onChange={event => setWeightUnit(event.target.value === 'lb' ? 'lb' : 'kg')}>
        <option value="kg">{t('Kilogrammes (kg)')}</option>
        <option value="lb">{t('Livres (lb)')}</option>
      </select>
      <p>{t('Choisis l’unité utilisée pour afficher les charges.')}</p>
      <label htmlFor="app-theme">{t('Apparence')}</label>
      <select id="app-theme" value={theme} onChange={event => {
        const next = event.target.value;
        setTheme(next); document.documentElement.dataset.theme = next;
        try { localStorage.setItem('mygymtracker-theme', next); } catch { /* Optional persistence. */ }
      }}><option value="light">{t('Clair')}</option><option value="dark">{t('Sombre')}</option></select>
    </div>
  </details>;
}
