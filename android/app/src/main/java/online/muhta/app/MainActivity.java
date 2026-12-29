package online.muhta.app;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // مقياسُ خطّ الهاتف (إعدادات الوصول) كان يضرب كلَّ نصوص التطبيق — حتى px —
    // فيلتفّ السطرُ ويُقصّ الزرُّ ويطبع الرأسُ فوق الفيديو (صورُ عامل التوصيل،
    // ١٣ أيلول). آيفون لا يفعل ذلك؛ فيُثبَّت هنا كي يكون التخطيطُ واحداً.
    getBridge().getWebView().getSettings().setTextZoom(100);

    // زرُّ الرجوع: الورقةُ المفتوحة أوّلاً (`__muhtaBack` في lib/overlay.ts)،
    // ثمّ الصفحةُ السابقة، ثمّ الخروج. كان يخرج من التطبيق دائماً.
    getOnBackPressedDispatcher()
        .addCallback(
            this,
            new OnBackPressedCallback(true) {
              @Override
              public void handleOnBackPressed() {
                WebView web = getBridge().getWebView();
                web.evaluateJavascript(
                    "!!(window.__muhtaBack && window.__muhtaBack())",
                    closed -> {
                      if ("true".equals(closed)) return;
                      if (web.canGoBack()) web.goBack();
                      else moveTaskToBack(true);
                    });
              }
            });
  }
}
