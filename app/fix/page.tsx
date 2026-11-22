import { FixGate } from '@/components/FixGate';
import { FixHome } from '@/components/FixHome';

/** ‎/fix/ — رئيسيةُ الصيانة: الخدماتُ وتوفّرُها بمدينتك، وطلباتُك وسياراتك. */
export default function FixPage() {
  return (
    <FixGate>
      <FixHome />
    </FixGate>
  );
}
