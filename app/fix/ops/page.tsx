import { AdminOnly } from '@/components/AdminOnly';
import { FixOps } from '@/components/FixOps';

/** ‎/fix/ops/ — غرفةُ العمليّات وإدارةُ القسم. للإدارة وحدَها: الحارسُ هنا
 *  في الواجهة، والحارسُ الحقيقيُّ في القاعدة (`fix_is_admin` داخل المناظير
 *  والدوالّ) — فإخفاءُ الزرّ ليس صلاحيّة. */
export default function FixOpsPage() {
  return (
    <AdminOnly>
      <FixOps />
    </AdminOnly>
  );
}
