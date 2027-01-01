package io.github.remiboes.etagere;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Ouvre le site Étagère choisi au premier lancement, avec appareil photo, fichiers, partage et touche retour. */
public class Accueil extends Activity {
  private static final int PHOTO = 1, FICHIER = 2, NOTIFS = 3;
  private WebView web;
  private String adresse;
  private PermissionRequest demandePhoto;
  private ValueCallback<Uri[]> demandeFichier;

  @Override protected void onCreate(Bundle etat) {
    super.onCreate(etat);
    final boolean nuit = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    final int fond = nuit ? 0xff121317 : 0xffffffff;
    FrameLayout cadre = new FrameLayout(this);
    cadre.setBackgroundColor(fond);
    web = new WebView(this);
    web.setBackgroundColor(fond);
    cadre.addView(web);
    setContentView(cadre);
    if (android.os.Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      int clair = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
      getWindow().getInsetsController().setSystemBarsAppearance(nuit ? 0 : clair, clair);
      cadre.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
        @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets w) {
          Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
          v.setPadding(i.left, i.top, i.right, i.bottom);
          return WindowInsets.CONSUMED;
        }
      });
    }
    regler();
    adresse = getPreferences(MODE_PRIVATE).getString("adresse", null);
    if (adresse == null) demanderAdresse("");
    else if (etat == null || web.restoreState(etat) == null) web.loadUrl(adresse + page(getIntent()));
    Veille.programmer(this);
  }

  /** Une notification ouvre la fiche de la série. */
  private static String page(Intent i) {
    int serie = i.getIntExtra("serie", 0);
    return serie > 0 ? "/#/fiche/" + serie : "/";
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (adresse != null && i.getIntExtra("serie", 0) > 0) web.loadUrl(adresse + page(i));
  }

  private void regler() {
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Pont(), "EtagereAndroid");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("etagere".equals(u.getScheme())) {
          if ("adresse".equals(u.getHost())) demanderAdresse(adresse); else web.loadUrl(adresse + "/");
          return true;
        }
        if (chezNous(u)) return false;
        if ("https".equals(u.getScheme()) || "mailto".equals(u.getScheme())) {
          try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { dire("Aucune appli ne peut ouvrir ce lien."); }
        }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame()) return;
        v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><meta name=color-scheme content='light dark'><body style='font:17px sans-serif;text-align:center;padding:30vh 24px 0'>"
            + "<h2>Serveur injoignable</h2><p>Vérifie ta connexion, puis réessaie.</p><p style='margin:32px'><a href='etagere://reessayer'>Réessayer</a></p><p><a href='etagere://adresse'>Changer d'adresse</a></p>", "text/html", "utf-8", null);
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(PermissionRequest d) {
        boolean video = d.getResources().length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(d.getResources()[0]);
        if (!video || !chezNous(d.getOrigin())) { d.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { d.grant(d.getResources()); return; }
        demandePhoto = d;
        requestPermissions(new String[] {Manifest.permission.CAMERA}, PHOTO);
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> retour, FileChooserParams p) {
        if (demandeFichier != null) demandeFichier.onReceiveValue(null);
        demandeFichier = retour;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, FICHIER); } catch (ActivityNotFoundException e) { demandeFichier = null; return false; }
        return true;
      }
    });
    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String url, String agent, String disposition, String type, long taille) {
        if (!chezNous(Uri.parse(url))) return;
        String nom = URLUtil.guessFileName(url, disposition, type);
        DownloadManager.Request d = new DownloadManager.Request(Uri.parse(url));
        d.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
        d.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nom);
        d.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(d);
        dire("Enregistré dans Téléchargements : " + nom);
      }
    });
  }

  private boolean chezNous(Uri u) {
    if (adresse == null || u == null) return false;
    Uri a = Uri.parse(adresse);
    return "https".equals(u.getScheme()) && a.getHost().equalsIgnoreCase(u.getHost()) && a.getPort() == u.getPort();
  }

  private void dire(String texte) { Toast.makeText(this, texte, Toast.LENGTH_LONG).show(); }

  private void demanderAdresse(String avant) {
    final EditText champ = new EditText(this);
    champ.setHint("etagere.exemple.com");
    champ.setSingleLine(true);
    champ.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
    champ.setText(avant);
    FrameLayout marge = new FrameLayout(this);
    int m = (int) (20 * getResources().getDisplayMetrics().density);
    marge.setPadding(m, 0, m, 0);
    marge.addView(champ);
    new AlertDialog.Builder(this).setTitle("Adresse d'Étagère").setMessage("L'adresse que tu ouvres dans ton navigateur. Demandée une seule fois.")
        .setView(marge).setCancelable(false).setPositiveButton("Continuer", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int n) { verifier(champ.getText().toString().trim()); }
        }).show();
  }

  /** N'enregistre l'adresse que si un serveur Étagère y répond. */
  private void verifier(final String saisie) {
    Uri u = Uri.parse(saisie.contains("://") ? saisie : "https://" + saisie);
    final String propre = u.getHost() == null ? "" : "https://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
    new Thread() {
      @Override public void run() {
        boolean trouve = false;
        try {
          HttpURLConnection c = (HttpURLConnection) new URL(propre + "/manifest.webmanifest").openConnection();
          c.setConnectTimeout(10000);
          c.setReadTimeout(10000);
          InputStream in = c.getInputStream();
          byte[] b = new byte[300];
          int n = 0, k;
          while (n < b.length && (k = in.read(b, n, b.length - n)) > 0) n += k;
          trouve = new String(b, 0, n, "UTF-8").contains("\"Étagère\"");
          in.close();
        } catch (Exception e) { /* adresse fausse ou pas de réseau : même message */ }
        final boolean ok = trouve;
        runOnUiThread(new Runnable() {
          @Override public void run() {
            if (isFinishing() || isDestroyed()) return;
            if (!ok) { dire("Étagère ne répond pas à cette adresse."); demanderAdresse(saisie); return; }
            adresse = propre;
            getPreferences(MODE_PRIVATE).edit().putString("adresse", propre).apply();
            web.loadUrl(propre + "/");
          }
        });
      }
    }.start();
  }

  private final class Pont {
    /** Demande l'autorisation une seule fois ; ensuite, c'est dans les réglages du téléphone. */
    @JavascriptInterface public void notifications() {
      runOnUiThread(new Runnable() {
        @Override public void run() {
          if (android.os.Build.VERSION.SDK_INT < 33 || getPreferences(MODE_PRIVATE).getBoolean("demande", false)) return;
          getPreferences(MODE_PRIVATE).edit().putBoolean("demande", true).apply();
          requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, NOTIFS);
        }
      });
    }
    @JavascriptInterface public void reglerNotifications() {
      runOnUiThread(new Runnable() {
        @Override public void run() {
          startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        }
      });
    }
    @JavascriptInterface public void partager(final String texte) {
      runOnUiThread(new Runnable() {
        @Override public void run() {
          startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texte), null));
        }
      });
    }
  }

  @Override public void onRequestPermissionsResult(int code, String[] noms, int[] reponses) {
    if (code != PHOTO || demandePhoto == null) return;
    if (reponses.length > 0 && reponses[0] == PackageManager.PERMISSION_GRANTED) demandePhoto.grant(demandePhoto.getResources()); else demandePhoto.deny();
    demandePhoto = null;
  }

  @Override protected void onActivityResult(int code, int resultat, Intent data) {
    if (code != FICHIER || demandeFichier == null) return;
    demandeFichier.onReceiveValue(resultat == RESULT_OK && data != null && data.getData() != null ? new Uri[] {data.getData()} : null);
    demandeFichier = null;
  }

  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.retourAppli && retourAppli())", new ValueCallback<String>() {
      @Override public void onReceiveValue(String ferme) {
        if ("true".equals(ferme)) return;
        if (web.canGoBack()) web.goBack(); else finish();
      }
    });
  }

  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onSaveInstanceState(Bundle etat) { super.onSaveInstanceState(etat); web.saveState(etat); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
