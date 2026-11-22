-- ═══ «الصيانة التقنية» — دورةُ طلبٍ كاملةٌ تُشغَّل ثمّ تُلغى ══════════════
--
-- الجداولُ والآلةُ والصلاحيّاتُ في الترحيلات الثلاثة قبله. وهذا يُجرّبها:
-- يبني مزوّدَين وعميلاً، ويمشي بطلبٍ من الإنشاء إلى الإغلاق، ثمّ يُلغي كلَّ
-- شيء. فإن سقطت دعوى سقط الترحيلُ هنا لا الشاشةُ غداً.
--
-- ويُثبت من جدول القبول: AC-06 (وجهةُ السطحة)، AC-10 (قابلٌ واحد)،
-- AC-12 (لا صلاحيّةَ لغريب)، AC-13 (عرضُ سعرٍ يحتاج موافقةَ العميل)،
-- AC-17 (الدينارُ عددٌ صحيح)، AC-20 (الضغطةُ المكرّرةُ لا تكرّر)،
-- AC-29 (مزوّدٌ خارجَ تغطيته لا يُسند إليه).
begin;

-- ── ٦ · يسقط الترحيلُ هنا لا الشاشةُ غداً ────────────────────────────────
--
-- دورةُ طلبٍ كاملةٌ تُشغَّل على بياناتٍ وهميّةٍ ثمّ تُلغى كلُّها. تُثبت:
-- AC-06 (وجهةُ السطحة)، AC-10 (قابلٌ واحد)، AC-12 (لا صلاحيّةَ لغريب)،
-- AC-13 (عرضُ سعرٍ جديدٌ يحتاج موافقة)، AC-17 (الدينارُ عددٌ صحيح)،
-- AC-20 (الضغطةُ المكرّرةُ لا تكرّر)، AC-29 (خارجَ التغطية لا يُسند).
do $guard$
declare
  v_cust uuid := gen_random_uuid();
  v_own1 uuid := gen_random_uuid();
  v_own2 uuid := gen_random_uuid();
  v_own3 uuid := gen_random_uuid();
  v_p1 uuid; v_p2 uuid; v_p3 uuid;
  v_req uuid; v_ref text; v_st text; v_who uuid;
  v_o1 uuid; v_o2 uuid;
  v_q uuid; v_qv smallint; v_qt integer;
  v_n int;
  v_caught boolean;
begin
  -- القسمُ مفتوحٌ داخل هذه المعاملة وحدَها؛ الإلغاءُ يعيده مطفأً.
  update app_config set value = 'true' where key = 'fix_enabled';

  insert into fix_providers (owner_id, name, kind, city, phone, status, availability, is_24h)
  values (v_own1, 'سطحة الفحص الأولى', 'tow', 'الرمادي', '07700000001', 'approved', 'online', true)
  returning id into v_p1;
  insert into fix_providers (owner_id, name, kind, city, phone, status, availability, is_24h)
  values (v_own2, 'سطحة الفحص الثانية', 'tow', 'الرمادي', '07700000002', 'approved', 'online', true)
  returning id into v_p2;

  -- والثالثُ في الفلوجة وحدَها — به يُختبر AC-29.
  insert into fix_providers (owner_id, name, kind, city, phone, status, availability, is_24h)
  values (v_own3, 'سطحة الفلوجة', 'tow', 'الفلوجة', '07700000003', 'approved', 'online', true)
  returning id into v_p3;

  insert into fix_coverage (provider_id, city, service) values
    (v_p1, 'الرمادي', 'tow_city'), (v_p2, 'الرمادي', 'tow_city'),
    (v_p3, 'الفلوجة', 'tow_city');

  -- التوفّرُ محسوبٌ لا مُعلن.
  select providers into v_n from fix_availability('الرمادي') where service = 'tow_city';
  assert v_n = 2, 'التوفّرُ لا يرى المزوّدَين: ' || coalesce(v_n::text, 'null');
  select state into v_st from fix_availability('الرمادي') where service = 'battery_jump';
  assert v_st = 'none', 'خدمةٌ بلا مزوّدٍ أُعلنت متوفّرة: ' || v_st;

  -- ── العميلُ يطلب ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_cust)::text, true);

  -- AC-06: سطحةٌ بلا وجهةِ إنزالٍ تُردّ.
  v_caught := false;
  begin
    perform fix_create(jsonb_build_object(
      'service', 'tow_city', 'city', 'الرمادي', 'area_text', 'حي الضباط'));
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-06: قُبلت سطحةٌ بلا مكان إنزال';

  select id, human_ref into v_req, v_ref from fix_create(jsonb_build_object(
    'service', 'tow_city', 'city', 'الرمادي', 'area_text', 'حي الضباط',
    'lat', 33.4258, 'lng', 43.3012, 'loc_precision', 'pin',
    'dropoff_text', 'كراج التأميم', 'vehicle_text', 'كيا سيراتو ٢٠١٤',
    'idem', 'guard-key-1'));
  assert v_req is not null, 'الطلبُ لم يُنشأ';
  assert v_ref like 'ص-%', 'المرجعُ غيرُ مقروء: ' || coalesce(v_ref, 'null');
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'submitted', 'الطلبُ لم يُرسَل: ' || v_st;

  -- AC-20: المفتاحُ نفسُه لا يُنشئ طلباً ثانياً.
  perform fix_create(jsonb_build_object(
    'service', 'tow_city', 'city', 'الرمادي', 'area_text', 'حي الضباط',
    'lat', 33.4258, 'lng', 43.3012, 'dropoff_text', 'كراج التأميم',
    'idem', 'guard-key-1'));
  select count(*) into v_n from fix_requests where customer_id = v_cust;
  assert v_n = 1, 'AC-20: الضغطةُ المكرّرةُ أنشأت ' || v_n || ' طلباً';

  -- ── العمليّات تُسند ──
  perform set_config('request.jwt.claims', '{}', true);
  perform fix_advance(v_req, 'searching', 'فحص');
  v_o1 := fix_offer(v_req, v_p1);
  v_o2 := fix_offer(v_req, v_p2);
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'offered', 'الطلبُ لم يُعرض: ' || v_st;

  -- AC-29: مزوّدُ الفلوجة لا يُسند إليه طلبُ الرمادي.
  v_caught := false;
  begin
    perform fix_offer(v_req, v_p3);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-29: أُسند طلبُ الرمادي إلى مزوّدٍ يغطّي الفلوجة وحدَها';

  -- ── AC-10: واحدٌ يقبل ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_own1)::text, true);
  assert fix_claim(v_o1) = 'accepted', 'المزوّدُ الأوّلُ لم يقبل';

  perform set_config('request.jwt.claims', json_build_object('sub', v_own2)::text, true);
  v_caught := false;
  begin
    perform fix_claim(v_o2);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-10: مزوّدان قبِلا الطلبَ نفسَه';
  select provider_id into v_who from fix_requests where id = v_req;
  assert v_who = v_p1, 'AC-10: الطلبُ نُسب لغير القابل';
  select count(*) into v_n from fix_offers where request_id = v_req and status = 'accepted';
  assert v_n = 1, 'AC-10: عروضٌ مقبولةٌ أكثرُ من واحد: ' || v_n;

  -- ── AC-12: غريبٌ لا يحرّك طلباً ──
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid())::text, true);
  v_caught := false;
  begin
    perform fix_advance(v_req, 'en_route');
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-12: غريبٌ حرّك طلباً ليس له';

  -- ── التنفيذ ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_own1)::text, true);
  perform fix_advance(v_req, 'en_route');
  perform fix_advance(v_req, 'arrived');
  perform fix_advance(v_req, 'in_progress');

  -- القفزُ الممنوع: من submitted إلى completed (بند ١٠.١). نُجرّبه عكسيّاً:
  -- محاولةُ المزوّدِ إغلاقَ الطلب من حالةٍ لا تسمح.
  v_caught := false;
  begin
    perform fix_advance(v_req, 'closed');
  exception when others then v_caught := true;
  end;
  assert v_caught, 'المزوّدُ أغلق الطلبَ مباشرةً';

  -- ── AC-13 و AC-17: عرضُ سعرٍ مفصّلٍ بأعدادٍ صحيحة ──
  v_caught := false;
  begin
    perform fix_quote_add(v_req, '[{"label":"أجرة","amount_iqd":"12.5"}]'::jsonb);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-17: قُبل مبلغٌ عشريّ';

  select id, version, total_iqd into v_q, v_qv, v_qt from fix_quote_add(
    v_req,
    '[{"label":"أجرة السطحة","amount_iqd":25000},{"label":"مسافة زائدة","amount_iqd":5000}]'::jsonb,
    'سحبٌ إلى كراج التأميم');
  assert v_qt = 30000, 'المجموعُ خاطئ: ' || v_qt;
  assert v_qv = 1, 'رقمُ النسخة خاطئ: ' || v_qv;
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'awaiting_extra', 'السعرُ الجديدُ لم يوقف الشغلَ للموافقة: ' || v_st;

  -- الموافقةُ لصاحب الطلب لا للمزوّد.
  v_caught := false;
  begin
    perform fix_quote_answer(v_q, true);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-13: المزوّدُ وافق على عرضِ نفسِه';

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust)::text, true);
  assert fix_quote_answer(v_q, true) = 'approved', 'العميلُ لم يستطع الموافقة';
  select total_iqd, status into v_qt, v_st from fix_requests where id = v_req;
  assert v_qt = 30000, 'المبلغُ لم يُثبَّت على الطلب';
  assert v_st = 'in_progress', 'الشغلُ لم يُستأنف بعد الموافقة: ' || v_st;

  -- ── الإنهاءُ والتقييم ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_own1)::text, true);
  perform fix_advance(v_req, 'completed');
  select jobs_done into v_n from fix_providers where id = v_p1;
  assert v_n = 1, 'عدّادُ إنجاز المزوّد لم يرتفع: ' || v_n;

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust)::text, true);
  perform fix_rate(v_req, 5::smallint, 'وصل بسرعة');
  perform fix_advance(v_req, 'closed');
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'closed', 'الطلبُ لم يُغلق: ' || v_st;

  -- السجلُّ كاملٌ: كلُّ انتقالٍ مكتوب.
  select count(*) into v_n from fix_events where request_id = v_req;
  assert v_n >= 7, 'سجلُّ الانتقالات ناقص: ' || v_n || ' حدثاً';

  perform set_config('request.jwt.claims', '', true);
  raise exception 'ROLLBACK_FIXTURES';
exception when others then
  if sqlerrm <> 'ROLLBACK_FIXTURES' then raise; end if;
end $guard$;

commit;
