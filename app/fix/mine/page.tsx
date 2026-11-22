import { FixGate } from '@/components/FixGate';
import { FixMine } from '@/components/FixMine';

/** ‎/fix/mine/ — طلباتي وتتبّعُها. والمعرّفُ في `?r=` لا في المسار: المشروع
 *  تصديرٌ ساكن، وطلبُ مواطنٍ لا يُعرف وقتَ البناء. */
export default function FixMinePage() {
  return (
    <FixGate>
      <FixMine />
    </FixGate>
  );
}
