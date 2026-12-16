import { stylesheet } from 'typestyle';

import { FontsRaw, Spacing } from '../styles';
import { breakpoints } from '../theme/breakpoints';

export const SearchContainerStyles = (isHome: boolean) => {
  const styles = stylesheet({
    container: {
      /*** maxWidth based on mozilla protocol large cards size; see https://protocol.mozilla.org/components/detail/card--large
       ***/
      maxWidth: '973px',
      margin: '0 auto',
      marginTop: isHome ? `${Spacing.layoutLarge + 20}px` : '0px',
      marginBottom: isHome ? '0px' : `${Spacing.xxLarge}px`,
      display: 'flex',
      justifyContent: 'center',
      flexDirection: 'column',
      $nest: {
        // Matches MUI's breakpoints.down('sm').
        [`@media (max-width: ${breakpoints.values.sm - 0.05}px)`]: {
          paddingInline: `${Spacing.Medium}px`,
        },
        '.search-default-title': {
          ...FontsRaw.HeadingXS,
          marginBottom: `${Spacing.xLarge + 10}px`,
          textAlign: 'center',
        },
      },
    },
  });

  return styles;
};
