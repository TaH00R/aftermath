// Temporary: replaced by the city once the terrace site is right.
import { describeScene, type WorldSceneProps } from "./worldModel.js";

export { describeScene } from "./worldModel.js";
export type { WorldSceneProps } from "./worldModel.js";

export default function WorldScene({ districts, selected }: WorldSceneProps) {
  return <p>{describeScene(districts, selected)}</p>;
}
