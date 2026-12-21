// Notiser (brief 141), undersida till Inställningar i profilpanelen. Kanaler och
// notistyper är dummy (lokalt läge medan sidan är öppen, sparas inte; riktiga
// inställningar, mejl och push kommer i steg F). Önskelistornas notiser är
// riktiga (brief 136) och kan inte stängas av: de är besked om något du gjort.
import { useState } from 'react';
import { View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import Toggle from '../Toggle';
import { GroupedRow, GroupedSection } from '../GroupedList';
import PanelPage from './PanelPage';

/** Texterna; går att byta här. */
export const NOTIFICATION_SETTINGS_TEXT = {
  title: 'Notiser',
  channels: 'Kanaler',
  inApp: 'I appen',
  email: 'Mejl',
  push: 'Telefonnotis',
  alwaysOn: 'Alltid på',
  soon: 'Kommer snart',
  types: 'Notistyper',
  wishlists: 'Önskelistor',
  reserved: 'Ändringar i det du reserverat',
  reservedHint: 'När någon tar bort eller ändrar en produkt du reserverat.',
};

// Dummyväxlar (Fas 0.5): bara lokalt läge medan sidan är öppen.
const TYPES = [
  { key: 'news', label: 'Nytt från det du följer', hint: 'Nya samlingar. Nya produkter syns i Följer.', initial: true },
  { key: 'price', label: 'Lägre pris på sparat', initial: true },
  { key: 'watch', label: 'Prisbevakningar', initial: true },
  { key: 'followers', label: 'Nya följare', initial: true },
  { key: 'mentions', label: 'Omnämningar', initial: true },
] as const;

export default function NotificationsSettingsPage() {
  const styles = useStyles();
  const t = NOTIFICATION_SETTINGS_TEXT;
  const [toggles, setToggles] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(TYPES.map((s) => [s.key, s.initial])),
  );

  return (
    <PanelPage title={t.title}>
      <View style={styles.sections}>
        <GroupedSection title={t.channels}>
          <GroupedRow label={t.inApp} value={t.alwaysOn} />
          <GroupedRow label={t.email} value={t.soon} />
          <GroupedRow label={t.push} value={t.soon} />
        </GroupedSection>

        <GroupedSection title={t.types}>
          {TYPES.map((s) => (
            <GroupedRow
              key={s.key}
              label={s.label}
              hint={'hint' in s ? s.hint : undefined}
              trailing={
                <Toggle
                  accessibilityLabel={s.label}
                  value={toggles[s.key]}
                  onValueChange={(on) => setToggles((prev) => ({ ...prev, [s.key]: on }))}
                />
              }
            />
          ))}
        </GroupedSection>

        <GroupedSection title={t.wishlists}>
          <GroupedRow label={t.reserved} value={t.alwaysOn} hint={t.reservedHint} />
        </GroupedSection>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  sections: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
}));
