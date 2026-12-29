// The button that reads the screen, or the panel that is open over the scene, in the browser's own voice.
import { useEffect, useRef, useState } from "react";
import { canSpeak, sentencesOf, speak } from "../game/speech.js";
import { Button } from "../ui/kit/index.js";

export function ReadAloud({ screen }: { screen: string }) {
  const [on, setOn] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  // Leaving the screen, or turning the setting off, ends the reading.
  useEffect(() => () => stop.current?.(), [screen]);
  if (!canSpeak()) return null;
  const toggle = (): void => {
    if (on) return stop.current?.();
    const root = document.querySelector("#main .shell__panel") ?? document.querySelector("#main .shell__brief") ?? document.getElementById("main");
    if (!root) return;
    setOn(true);
    stop.current = speak(sentencesOf(root), () => setOn(false));
  };
  return <Button icon="sound" onClick={toggle}>{on ? "Stop reading" : "Read aloud"}</Button>;
}
