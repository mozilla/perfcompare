import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import { style } from 'typestyle';

import { useAppSelector, useAppDispatch } from '../../hooks/app';
import { updateThemeMode } from '../../reducers/ThemeSlice';
import { Spacing, SwitchRaw } from '../../styles';

function ToggleDarkMode() {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.theme.mode);
  const isDark = theme == 'dark';

  const switchStyle = SwitchRaw(isDark ? 'dark' : 'light');

  const toggleColorMode = () => {
    const themeMode = isDark ? 'light' : 'dark';
    dispatch(updateThemeMode(themeMode));
    localStorage.setItem('theme', themeMode);
  };

  const styles = {
    box: style({
      display: 'flex',
      alignItems: 'center',
      gap: `${Spacing.Small}px`,
      margin: 0,
      $nest: {
        '.toggle-switch': switchStyle.stylesRaw,
      },
    }),
  };

  return (
    <Box className={`toggle-dark-mode ${styles.box}`}>
      <LightModeOutlined sx={{ opacity: isDark ? 0.5 : 1 }} />
      <Switch
        checked={isDark}
        onChange={toggleColorMode}
        className='toggle-switch toggle-dark-mode'
        name='toggle-dark-mode'
        slotProps={{ input: { 'aria-label': 'Dark mode switch' } }}
      />
      <DarkModeOutlined sx={{ opacity: isDark ? 1 : 0.5 }} />
    </Box>
  );
}

export default ToggleDarkMode;
