import { Composition } from "remotion";
import { DURATION, FPS, HEIGHT, WIDTH } from "./clock";
import { TapehostAd } from "./TapehostAd";

export const RemotionRoot: React.FC = () => (
	<>
		<Composition
			id="TapehostAd"
			component={TapehostAd}
			durationInFrames={DURATION}
			fps={FPS}
			width={WIDTH}
			height={HEIGHT}
			defaultProps={{}}
		/>
	</>
);