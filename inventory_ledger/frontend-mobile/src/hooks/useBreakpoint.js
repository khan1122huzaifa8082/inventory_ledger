import { useWindowDimensions } from 'react-native';

/**
 * Responsive breakpoints (Tailwind-style widths):
 *   sm  < 640   phones
 *   md  < 1024  tablets / narrow windows
 *   lg >= 1024  desktop
 * Re-renders automatically on window resize / rotation.
 */
export default function useBreakpoint() {
  const { width } = useWindowDimensions();
  const breakpoint = width >= 1024 ? 'lg' : width >= 640 ? 'md' : 'sm';
  return {
    breakpoint,
    width,
    isSm: breakpoint === 'sm',
    isMd: breakpoint === 'md',
    isLg: breakpoint === 'lg',
  };
}
