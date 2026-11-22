import { FixGate } from '@/components/FixGate';
import { FixRequest } from '@/components/FixRequest';

/** ‎/fix/request/ — إنشاءُ طلبٍ حقيقيّ: المكان، السيارة، العطل، ثمّ تأكيد. */
export default function FixRequestPage() {
  return (
    <FixGate>
      <FixRequest />
    </FixGate>
  );
}
