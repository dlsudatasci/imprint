import Confetti from "react-confetti";
import { useWindowSize } from "react-use";

/** The confetti over the finished screen, the size of the window. Loaded only there (done.jsx). */
export default function DoneConfetti({ pieces }) {
  const { width, height } = useWindowSize();
  return <Confetti width={width} height={height} recycle={false} numberOfPieces={pieces} gravity={0.15} />;
}
