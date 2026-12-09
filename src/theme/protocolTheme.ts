// Style overrides for typography to match Mozilla Protocol design system
// https://protocol.mozilla.org/
import { createTheme, Theme } from '@mui/material/styles';

import { Colors } from '../styles';
import components from './components';
import typography from './typography';
import type { ThemeMode } from '../types/state';

const lightMode = {
  background: {
    default: Colors.Background300,
  },
  primary: {
    main: Colors.PrimaryDefault,
  },
  secondary: {
    main: Colors.SecondaryDefault,
    dark: Colors.SecondaryHover,
  },
  tableHeaderButton: {
    main: Colors.Background200,
    dark: Colors.SecondaryHover,
  },
  text: {
    primary: Colors.PrimaryText,
    secondary: Colors.SecondaryText,
    disabled: Colors.TextDisabled,
  },
  icons: {
    success: Colors.IconLightSuccess,
    error: Colors.IconLightError,
  },
  status: {
    improvement: Colors.Background500,
    regression: Colors.Background400,
    alert: Colors.Background600,
  },
  revisionRow: {
    background: Colors.Background200,
  },
  expandedRow: {
    background: Colors.SecondaryDefault,
  },
  searchDropdown: {
    background: Colors.Background300,
    hover: Colors.SecondaryHover,
    active: Colors.SecondaryActive,
  },

  manWhitneyComps: {
    background: Colors.Background100,
    compareMetricsBg: Colors.Background300,
  },
  tagOptions: {
    text: Colors.InvertedText,
    backgroundColorOption1: Colors.TagOptionBackground3n,
    backgroundColorOption2: Colors.TagOptionBackground3n1,
    backgroundColorOption3: Colors.TagOptionBackground3n2,
  },
};

const darkMode = {
  background: {
    default: Colors.Background100Dark,
  },
  primary: {
    main: Colors.PrimaryDark,
  },
  secondary: {
    main: Colors.Background300Dark,
    dark: Colors.SecondaryHoverDark,
  },
  tableHeaderButton: {
    main: Colors.Background200Dark,
    dark: Colors.SecondaryHoverDark,
  },
  text: {
    primary: Colors.PrimaryTextDark,
    secondary: Colors.SecondaryTextDark,
    disabled: Colors.TextDisabledDark,
  },
  icons: {
    success: Colors.IconDarkSuccess,
    error: Colors.IconDarkError,
  },
  status: {
    improvement: Colors.Background500Dark,
    regression: Colors.Background400Dark,
    alert: Colors.Background600Dark,
  },
  revisionRow: {
    background: Colors.Background200Dark,
  },
  expandedRow: {
    background: Colors.Background100Dark,
  },
  searchDropdown: {
    background: Colors.Background300Dark,
    hover: Colors.SecondaryHoverDark,
    active: Colors.SecondaryActiveDark,
  },
  manWhitneyComps: {
    background: Colors.Background100Dark,
    compareMetricsBg: Colors.Background300Dark,
  },
  tagOptions: {
    text: Colors.InvertedTextDark,
    backgroundColorOption1: Colors.TagOptionBackground3nDark,
    backgroundColorOption2: Colors.TagOptionBackground3n1Dark,
    backgroundColorOption3: Colors.TagOptionBackground3n2Dark,
  },
};

// Protocol layout breakpoints: phones < sm, tablets sm–md, desktops md and up.
// https://protocol.mozilla.org/components/detail/content-container--default.html
const breakpoints = {
  values: { xs: 0, sm: 768, md: 1024, lg: 1312, xl: 1440 },
};

const getDesignTokens = (modeVal: ThemeMode) => ({
  breakpoints,
  palette: {
    mode: modeVal,
    ...(modeVal === 'light' ? lightMode : darkMode),
  },
});

const getProtocolTheme = (storedMode: string) => {
  const protocolTheme: Theme = createTheme(
    getDesignTokens(storedMode as ThemeMode),
    {
      components,
      typography,
    },
  );

  return { protocolTheme };
};
export default getProtocolTheme;

// Make the new palette entry tableHeaderButton usable in the rest of the code
// See https://mui.com/material-ui/customization/palette/#typescript
declare module '@mui/material/Button' {
  interface ButtonPropsColorOverrides {
    tableHeaderButton: true;
  }
}
declare module '@mui/material/ButtonGroup' {
  interface ButtonGroupPropsColorOverrides {
    tableHeaderButton: true;
  }
}

declare module '@mui/material/styles' {
  interface Palette {
    searchDropdown: {
      background: string;
      hover: string;
      active: string;
    };
  }
  interface PaletteOptions {
    searchDropdown?: {
      background?: string;
      hover?: string;
      active?: string;
    };
  }
}
