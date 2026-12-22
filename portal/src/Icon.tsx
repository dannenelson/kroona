// Appens linjeikoner (assets/svg/icons, linje 1,5, currentColor) och logotyp.
import logo from '../../assets/logos/kroona.svg?raw';

// Bara ikonerna portalen använder (globben tar annars med hela uppsättningen).
const icons = import.meta.glob(
  '../../assets/svg/icons/{document-1,tag,home,layers,shopping-bag,folder,moon,sun,log-out,search,chevron-down,chevron-left,refresh-1,close,trending-up,check,flag}.svg',
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

export type IconName = 'document-1' | 'tag' | 'home' | 'layers' | 'shopping-bag' | 'folder' | 'moon' | 'sun' | 'log-out' | 'search' | 'chevron-down' | 'chevron-left' | 'refresh-1' | 'close' | 'trending-up' | 'check' | 'flag';

function svg(name: string): string {
  return icons[`../../assets/svg/icons/${name}.svg`] ?? '';
}

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return (
    <span
      className="icon"
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
      dangerouslySetInnerHTML={{ __html: svg(name) }}
    />
  );
}

export function Logo() {
  return <span className="logo" role="img" aria-label="Kroona" dangerouslySetInnerHTML={{ __html: logo }} />;
}

export const hasIcon = (name: string) => !!svg(name);
