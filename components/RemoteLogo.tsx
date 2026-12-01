// Logotyp från Storage (brief 87): SVG-texten hämtas via useSvg (TanStack Query,
// cachad) och ritas med SvgXml. Medan den laddas ritas en tom yta i samma storlek.
import { memo } from 'react';
import { View } from 'react-native';
import { SvgXml, type SvgProps } from 'react-native-svg';
import { useSvg } from '../lib/db/hooks';
import type { LogoComponent } from '../lib/db/logos';

const RemoteLogo = memo(function RemoteLogo({ url, ...props }: SvgProps & { url: string }) {
  const { data } = useSvg(url);
  if (!data) return <View style={[{ width: props.width as number, height: props.height as number }, props.style]} />;
  return <SvgXml xml={data} {...props} />;
});

export default RemoteLogo;

/** En LogoComponent per adress, så att samma logotyp behåller identitet mellan renderingar. */
const cache = new Map<string, LogoComponent>();
export function logoFromUrl(url: string | undefined): LogoComponent | undefined {
  if (!url) return undefined;
  let Logo = cache.get(url);
  if (!Logo) {
    Logo = (props: SvgProps) => <RemoteLogo url={url} {...props} />;
    cache.set(url, Logo);
  }
  return Logo;
}
