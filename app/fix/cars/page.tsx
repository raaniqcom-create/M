import { FixGate } from '@/components/FixGate';
import { FixCars } from '@/components/FixCars';

/** ‎/fix/cars/ — سياراتُ العميل. تسجيلُها اختياريٌّ ويختصر الطلب. */
export default function FixCarsPage() {
  return (
    <FixGate>
      <FixCars />
    </FixGate>
  );
}
