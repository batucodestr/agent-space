import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import { Composition, registerRoot } from "remotion";
import { Montage, type Links } from "../src/studio/video/Composition";
import { empty, length, type Project } from "../src/studio/video/timeline";

const Root = () => <Composition id="montage" component={Montage} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ project: empty(), media: {} as Links }}
  calculateMetadata={({ props }: { props: { project: Project } }) => ({ width: props.project.width, height: props.project.height, fps: props.project.fps, durationInFrames: length(props.project) })} />;
registerRoot(Root);
