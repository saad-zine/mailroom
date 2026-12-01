import { Composition } from 'remotion';
import './fonts';
import { Hero } from './Video';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Hero"
        component={Hero}
        durationInFrames={450}
        fps={30}
        width={1920}
        height={1200}
      />
    </>
  );
};
