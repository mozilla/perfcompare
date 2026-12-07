import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';

import { NavBarLink } from './NavBarLink';
import ToggleDarkMode from './ToggleDarkModeButton';
import headerBGImage from '../../assets/header-background.svg';
import { useAppSelector } from '../../hooks/app';
import { Strings } from '../../resources/Strings';
import { Colors } from '../../styles/Colors';
import { Spacing } from '../../styles/Spacing';

interface PerfCompareHeaderProps {
  isHome?: boolean;
}

const strings = Strings.components.header;
const phoneTitleSize = '2.5rem';

function PerfCompareHeader({ isHome }: PerfCompareHeaderProps) {
  const themeMode = useAppSelector((state) => state.theme.mode);
  const lightBg = isHome ? Colors.Background200 : '#ffffff';
  const darkBg = isHome ? Colors.Background200Dark : Colors.Background100Dark;
  // The results-page bar also holds the title, so it runs out of room sooner.
  const rowFrom = isHome ? 'sm' : 'md';

  return (
    <Grid
      className='header-container'
      sx={{
        padding: 0,
        width: '100%',
        minHeight: isHome ? { xs: 'auto', sm: '357px' } : 'auto',
        backgroundColor: themeMode == 'light' ? lightBg : darkBg,
        backgroundImage: isHome ? `url(${headerBGImage.toString()})` : 'none',
        backgroundPosition: 'center top',
        backgroundRepeat: 'no-repeat',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', [rowFrom]: 'row' },
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
        }}
      >
        <Box
          sx={{
            alignSelf: { xs: 'flex-start', [rowFrom]: 'auto' },
            padding: {
              xs: `${Spacing.Medium}px`,
              [rowFrom]: `${Spacing.xLarge}px`,
            },
          }}
        >
          <ToggleDarkMode />
        </Box>
        {!isHome && (
          <Typography
            variant='h2'
            className='perfcompare-header'
            sx={(theme) => ({
              marginBottom: '0 !important',
              fontFamily: 'Zilla Slab',
              order: { xs: 1, md: 0 },
              paddingBottom: { xs: `${Spacing.Medium}px`, md: 0 },
              [theme.breakpoints.down('sm')]: { fontSize: phoneTitleSize },
            })}
          >
            {strings.title}
          </Typography>
        )}
        <Box
          className='nav-links'
          sx={{
            display: 'flex',
            gap: 2,
            flexWrap: 'wrap',
            justifyContent: 'center',
            padding: {
              xs: `0 ${Spacing.Medium}px ${Spacing.Medium}px`,
              [rowFrom]: `${Spacing.xLarge}px`,
            },
          }}
        >
          <NavBarLink
            href={Strings.components.docs.href}
            text={Strings.components.docs.linkText}
            tooltip={Strings.components.docs.tooltip}
          />
          <NavBarLink
            href={Strings.components.source.href}
            text={Strings.components.source.linkText}
            tooltip={Strings.components.source.tooltip}
          />
          <NavBarLink
            href={Strings.components.contact.href}
            text={Strings.components.contact.linkText}
            tooltip={Strings.components.contact.tooltip}
          />
          <NavBarLink
            href={Strings.components.bugs.href}
            text={Strings.components.bugs.linkText}
            tooltip={Strings.components.bugs.tooltip}
          />
        </Box>
      </Box>
      {isHome && (
        <Box
          className='header-text'
          sx={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            maxWidth: '472px',
            margin: '0 auto',
            paddingInline: { xs: `${Spacing.Medium}px`, sm: 0 },
            // sm+ keeps the space the removed "Learn more" button took up.
            paddingBottom: {
              xs: `${Spacing.xLarge}px`,
              sm: `${Spacing.layoutXLarge + 14}px`,
            },
          }}
        >
          <Typography
            variant='h1'
            align='center'
            gutterBottom
            className='perfcompare-header'
            sx={(theme) => ({
              marginBottom: `${Spacing.Large}px`,
              [theme.breakpoints.down('sm')]: { fontSize: phoneTitleSize },
            })}
          >
            {strings.title}
          </Typography>
          <Typography
            component='div'
            align='center'
            gutterBottom
            className='perfcompare-tagline'
            sx={{ marginBottom: `${Spacing.xxLarge}px` }}
          >
            {strings.tagline}
          </Typography>
        </Box>
      )}
    </Grid>
  );
}

export default PerfCompareHeader;
