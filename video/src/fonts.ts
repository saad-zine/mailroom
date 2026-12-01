import { loadFont } from '@remotion/fonts';
import { staticFile } from 'remotion';

await Promise.all([
  loadFont({
    family: 'Inter',
    url: staticFile('fonts/inter-normal-300-800.woff2'),
    weight: '300 800',
    display: 'block',
  }),
  loadFont({
    family: 'Geist Mono',
    url: staticFile('fonts/geist-mono-normal-300-600.woff2'),
    weight: '300 600',
    display: 'block',
  }),
  loadFont({
    family: 'Noto Sans Arabic',
    url: staticFile('fonts/noto-sans-arabic-400-700.woff2'),
    weight: '400 700',
    display: 'block',
  }),
]);
