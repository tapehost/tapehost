import { FilmShell } from "./motion-film/FilmShell";
import { cue } from "./clock";
import { TapehostFilmScene } from "./TapehostFilmScene";
import { theme } from "./theme";

export const TapehostAd: React.FC = () => (
	<FilmShell
		Scene={TapehostFilmScene}
		ground={theme.bg}
		audio={typeof cue.audioFile === "string" ? cue.audioFile : "voiceover.mp3"}
	/>
);