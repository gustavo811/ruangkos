import { useWindowDimensions } from 'react-native';

export type ScreenBreakpoint = 'compact' | 'phone' | 'tablet';

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isLandscape: boolean;
  isCompact: boolean;
  isTablet: boolean;
  breakpoint: ScreenBreakpoint;
  horizontalPadding: number;
  contentMaxWidth: number | undefined;
  gridColumns: 1 | 2;
}

/**
 * Responsive layout hook for RuangKos so screens adapt smoothly across
 * compact phones, standard phones, tablets, and portrait/landscape orientations.
 */
export function useResponsiveLayout(): ResponsiveMetrics {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTablet = width >= 768;
  const isCompact = width < 375;

  const breakpoint: ScreenBreakpoint = isTablet
    ? 'tablet'
    : isCompact
      ? 'compact'
      : 'phone';

  return {
    width,
    height,
    isLandscape,
    isCompact,
    isTablet,
    breakpoint,
    horizontalPadding: isTablet ? 28 : isCompact ? 12 : 16,
    contentMaxWidth: isTablet ? 860 : undefined,
    gridColumns: isTablet || (isLandscape && width >= 640) ? 2 : 1,
  };
}
