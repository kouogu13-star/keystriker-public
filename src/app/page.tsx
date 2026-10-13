import { TypingBoard } from "@/components/TypingBoard";
import { FIRST_TOPIC } from "@/lib/topics";

export default function Home() {
  return (
    <main>
      <TypingBoard topic={FIRST_TOPIC} />
    </main>
  );
}
