import { FixGate } from '@/components/FixGate';
import { FixProviderScreen } from '@/components/FixProvider';

/** ‎/fix/provider/ — لوحةُ المزوّد: حضورُه وطلباتُه وعروضُ أسعاره. */
export default function FixProviderPage() {
  return (
    <FixGate open="provider">
      <FixProviderScreen />
    </FixGate>
  );
}
