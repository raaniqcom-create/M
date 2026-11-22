import { FixGate } from '@/components/FixGate';
import { FixJoin } from '@/components/FixProvider';

/** ‎/fix/join/ — تسجيلُ مزوّد. مفتوحٌ قبل القسم: لا يُفتح القسمُ للناس قبل
 *  أن يكون فيه مزوّدون، ولا يُجمع المزوّدون وبابُهم خلف البوّابة. */
export default function FixJoinPage() {
  return (
    <FixGate open="join">
      <FixJoin />
    </FixGate>
  );
}
