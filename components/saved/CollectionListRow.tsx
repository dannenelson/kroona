// Samling som rad, delad av Sparat (Mina listor, Följer) och Visa alla (brief 35, 127).
import { useId } from 'react';
import { useRouter } from 'expo-router';
import { makeStyles, listRow, radius } from '../../theme';
import ListRow from '../ListRow';
import CollectionMosaic from '../CollectionMosaic';
import { COLLECTION_BOUNDARY_GROUP } from '../product/productTransition';
import type { IconName } from '../Icon';
import type { ContextMenuItem } from '../ProductContextMenu';

/** Samling som rad: mosaikthumb 56/r14 (kompakt 48/r12), zoom till Samlingsdetalj. */
export default function CollectionListRow({
  id,
  title,
  subtitle,
  subtitleIcon,
  images,
  menuItems,
  menuButton = false,
  compact = false,
}: {
  id: string;
  title: string;
  subtitle: string;
  subtitleIcon?: IconName;
  images: string[];
  menuItems: ContextMenuItem[];
  /** "Mer"-knapp till höger som öppnar samma meny . */
  menuButton?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const styles = useStyles();
  const b = `${id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = compact ? listRow.compactThumb : listRow.thumb;
  const thumbRadius = compact ? radius.control : radius.card;
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      subtitleIcon={subtitleIcon}
      compact={compact}
      thumb={
        <CollectionMosaic
          images={images}
          style={[styles.thumbMosaic, { width: size, height: size, borderRadius: thumbRadius }]}
        />
      }
      thumbRadius={thumbRadius}
      boundary={{ id: b, group: COLLECTION_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/collection/[id]', params: { id, b } })}
      menuItems={menuItems}
      menuImageUri={images[0]}
      menuButton={menuButton}
    />
  );
}

const useStyles = makeStyles(() => ({
  thumbMosaic: {
    borderCurve: 'continuous',
  },
}));
