package io.github.remiboes.etagere;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

/** Toutes les 3 heures environ, demande au serveur si des épisodes sont sortis et affiche une notification. */
public class Veille extends JobService {
  private static final int TACHE = 1;
  private static final String CANAL = "episodes";

  static void programmer(Context c) {
    JobScheduler s = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
    if (s.getPendingJob(TACHE) != null) return;
    s.schedule(new JobInfo.Builder(TACHE, new ComponentName(c, Veille.class)).setPeriodic(3 * 3600 * 1000L)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
  }

  @Override public boolean onStartJob(final JobParameters p) {
    final NotificationManager n = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    final SharedPreferences memoire = getSharedPreferences("Accueil", MODE_PRIVATE); // celles de l'écran principal
    final String adresse = memoire.getString("adresse", null);
    int heure = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
    if (adresse == null || !n.areNotificationsEnabled() || heure < 9 || heure >= 22) return false; // rien la nuit
    final String temoin = CookieManager.getInstance().getCookie(adresse);
    if (temoin == null) return false;
    new Thread() {
      @Override public void run() {
        try { annoncer(n, memoire, new JSONArray(lire(adresse + "/api/nouveautes", temoin))); }
        catch (Exception e) { /* serveur injoignable ou déconnecté : on réessaiera au prochain passage */ }
        jobFinished(p, false);
      }
    }.start();
    return true;
  }

  @Override public boolean onStopJob(JobParameters p) { return false; }

  private static String lire(String url, String temoin) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setInstanceFollowRedirects(false);
    c.setConnectTimeout(15000);
    c.setReadTimeout(15000);
    c.setRequestProperty("Cookie", temoin);
    try (InputStream in = c.getInputStream()) {
      ByteArrayOutputStream tout = new ByteArrayOutputStream();
      byte[] b = new byte[8192];
      for (int k; (k = in.read(b)) > 0; ) tout.write(b, 0, k);
      return tout.toString("UTF-8");
    } finally { c.disconnect(); }
  }

  private void annoncer(NotificationManager n, SharedPreferences memoire, JSONArray tout) throws Exception {
    int dernier = memoire.getInt("annonce", 0), plusGrand = dernier;
    JSONArray neufs = new JSONArray();
    for (int i = 0; i < tout.length(); i++) {
      int id = tout.getJSONObject(i).getInt("id");
      if (id > dernier) neufs.put(tout.getJSONObject(i));
      plusGrand = Math.max(plusGrand, id);
    }
    if (neufs.length() == 0) return;
    n.createNotificationChannel(new NotificationChannel(CANAL, "Nouveaux épisodes", NotificationManager.IMPORTANCE_DEFAULT));
    if (neufs.length() > 3) {
      StringBuilder titres = new StringBuilder();
      for (int i = 0; i < neufs.length(); i++) titres.append(i == 0 ? "" : ", ").append(neufs.getJSONObject(i).getString("titre"));
      montrer(n, 0, "Nouveaux épisodes pour " + neufs.length() + " séries", titres.toString());
    } else for (int i = 0; i < neufs.length(); i++) {
      JSONObject o = neufs.getJSONObject(i);
      int nombre = o.getInt("nombre");
      montrer(n, o.getInt("oeuvre"), o.getString("titre"), nombre > 1 ? nombre + " nouveaux épisodes, à partir de la saison " + o.getInt("saison") + ", épisode " + o.getInt("episode")
          : "Saison " + o.getInt("saison") + ", épisode " + o.getInt("episode") + " est sorti");
    }
    memoire.edit().putInt("annonce", plusGrand).commit();
  }

  private void montrer(NotificationManager n, int serie, String titre, String texte) {
    Intent ouvrir = new Intent(this, Accueil.class).putExtra("serie", serie).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    n.notify(serie, new Notification.Builder(this, CANAL).setSmallIcon(icone(this)).setColor(0xff2743c9).setContentTitle(titre).setContentText(texte)
        .setStyle(new Notification.BigTextStyle().bigText(texte)).setAutoCancel(true)
        .setContentIntent(PendingIntent.getActivity(this, serie, ouvrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
  }

  private static int icone(Context c) { return c.getResources().getIdentifier("notif", "drawable", c.getPackageName()); }
}
