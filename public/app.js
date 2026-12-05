const el = id => document.getElementById(id);
const buttons = [el('start'), el('feedback'), el('end')];
let sending = false;

function status(text, state = 'idle') {
  el('result').textContent = text;
  el('result').dataset.state = state;
}
function refresh() {
  const agent = el('agent').value.trim() || 'Agent';
  const task = el('task').value.trim() || 'Deine nächste Aufgabe';
  el('preview-start').textContent = `[${agent}] ⏳ Start`;
  el('preview-end').textContent = `[${agent}] ✅ Fertig · 2m 14s`;
  el('preview-task-start').textContent = el('preview-task-end').textContent = task;
  el('preview-summary').textContent = el('summary').value;
  el('prompt-text').textContent = makePrompt(agent);
}
function makePrompt(agent) {
  return `Folgendes sollst du ab jetzt immer tun:

Benachrichtige mich bei jeder Aufgabe über meine Agent-Notify-App.

Basis-URL: ${window.location.origin}
Zugriffsschlüssel: <AKTUELLEN_KEY_EINSETZEN>
Dein Benachrichtigungsname: ${agent}

Behalte diesen Namen bei weiteren Aufgaben in diesem Chat bei.

Der Name darf inklusive Emoji maximal 40 Zeichen enthalten.
Keine Zeilenumbrüche oder eckigen Klammern; die App ergänzt die Klammern.

1. Rufe vor Arbeitsbeginn mit deinem Web-Werkzeug auf:
   /api/notify?event=start&key=<KEY>&agent=<DEIN_BENACHRICHTIGUNGSNAME>&task=<KURZE_AUFGABENBESCHREIBUNG>

2. Bewahre receipt, endUrl und feedbackUrl aus derselben Start-Antwort
   vollständig und unverändert auf. Die Links enthalten den Beleg und den
   Zugriffsschlüssel bereits korrekt kodiert. Es sind relative Pfade auf
   der oben angegebenen Basis-URL, keine fremden Domains.
   Beleg und Links niemals aus dem Gedächtnis abtippen, dekodieren,
   rekonstruieren, korrigieren oder erneut komplett URL-kodieren.

3. Wenn du eine Antwort oder Entscheidung von mir brauchst:
   Verwende die Basis-URL plus den unveränderten feedbackUrl-Wert und hänge
   direkt die URL-kodierte konkrete kurze Rückfrage an. feedbackUrl endet
   bereits mit &message=; keine weiteren Parameter ergänzen.
   Stelle die Frage auch im Chat. Telegram ist nur die Benachrichtigung;
   meine Antwort erhältst du im Agenten-Chat. Behalte die ursprünglichen
   Links und den Beleg für den Abschluss. Die Wartezeit zählt zur Gesamtdauer.

4. Nach Abschluss, vor deiner finalen Antwort:
   Verwende die Basis-URL plus den unveränderten endUrl-Wert und hänge
   direkt die URL-kodierte Zusammenfassung aus zwei kurzen Sätzen an.
   endUrl endet bereits mit &summary=; keine weiteren Parameter ergänzen.

Fehlen die Fortsetzungslinks, verwende nur den exakt übernommenen Originalbeleg:
   /api/notify?event=feedback&key=<KEY>&receipt=<BELEG>&message=<KONKRETE_KURZE_RUECKFRAGE>
   /api/notify?event=end&key=<KEY>&receipt=<BELEG>&summary=<ZWEI_KURZE_SAETZE>
Ist der Originalbeleg nicht verfügbar, erfinde keinen Ersatz und melde dies offen.

Kodiere jeden Parameterwert einzeln korrekt als URL-Komponente,
insbesondere den Schlüssel und den Namen mit Emoji.
Keine Secrets in Name, Aufgabe oder Zusammenfassung.
Gib den Schlüssel nicht in deiner Antwort wieder.

Prüfe die Antworten. Wiederhole fehlgeschlagene oder unklare Aufrufe nicht
automatisch, da doppelte Nachrichten entstehen können. Falls der Zugriff nicht
möglich ist, erledige die Aufgabe trotzdem und weise in der finalen Antwort
auf die fehlende Benachrichtigung hin.

Voraussetzung: ALLOW_AGENT_GET=true auf dieser Instanz. Dieser Modus überträgt
den Zugriffsschlüssel in der URL; er kann in Chat-Verläufen und Logs landen.

Meine eigentliche Aufgabe:
<AUFGABE_HIER_EINSETZEN>`;
}
async function send(event) {
  if (sending || !el('key').reportValidity()) return;
  if (event === 'start') {
    if (!el('agent').reportValidity() || !el('task').reportValidity()) return;
    if (el('receipt').value.trim() && !window.confirm('Ein Start-Beleg ist bereits vorhanden. Ein erneuter Start sendet eine weitere Nachricht und ersetzt den Beleg. Fortfahren?')) return;
  } else {
    if (!el('receipt').value.trim()) {
      status('Bitte zuerst Start senden oder einen vorhandenen Start-Beleg einsetzen.', 'error');
      el('receipt').closest('details').open = true;
      el('receipt').focus();
      return;
    }
    if (event === 'feedback' && !el('question').value.trim()) {
      status('Bitte eine kurze Rückfrage eingeben.', 'error');
      el('question').focus();
      return;
    }
    if (event === 'end' && !el('summary').reportValidity()) return;
  }
  sending = true;
  buttons.forEach(button => { button.disabled = true; });
  status('Wird gesendet …');
  try {
    const response = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${el('key').value}` },
      body: JSON.stringify({ event, agent: el('agent').value, task: el('task').value, receipt: el('receipt').value.trim(), summary: el('summary').value, message: el('question').value }),
      signal: AbortSignal.timeout(15000),
    });
    const text = await response.text();
    el('technical').textContent = `HTTP ${response.status}\n${text}`;
    const receipt = text.match(/^receipt=(.+)$/m);
    if (receipt) el('receipt').value = receipt[1];
    if (!response.ok || !text.startsWith('OK ')) {
      const errors = {
        400: 'Bitte Eingaben und Start-Beleg prüfen.',
        401: 'Der Zugriffsschlüssel wurde nicht akzeptiert.',
        405: 'Diese Methode ist auf dem Deployment nicht verfügbar.',
        503: 'Server-Konfiguration unvollständig. Vercel-Variablen setzen und neu deployen.',
        502: 'Telegram-Versand fehlgeschlagen oder unklar. Nicht automatisch erneut senden: Duplikate sind möglich.',
      };
      status(errors[response.status] || 'Unerwartete Antwort. Versandstatus prüfen; nicht automatisch erneut senden.', 'error');
      return;
    }
    if (event === 'start') status('Start von Telegram angenommen – still gesendet. Jetzt kurz warten und Ende senden.', 'success');
    else if (event === 'feedback') status('Rückfrage von Telegram angenommen. Der Start-Beleg bleibt für den Abschluss erhalten.', 'success');
    else {
      const match = text.match(/durationMs=(\d+)/);
      status(`Ende von Telegram angenommen${match ? ` · Gesamtdauer: ${(Number(match[1]) / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s` : ''}.`, 'success');
      el('receipt').value = '';
    }
  } catch {
    status('Verbindung unterbrochen oder Zeitlimit erreicht. Versandstatus unklar; erneutes Senden kann doppelte Nachrichten erzeugen.', 'error');
  } finally {
    sending = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}
el('notify').addEventListener('submit', event => { event.preventDefault(); send('start'); });
el('feedback').addEventListener('click', () => send('feedback'));
el('end').addEventListener('click', () => send('end'));
['agent', 'task', 'summary'].forEach(id => el(id).addEventListener('input', refresh));
async function copyPrompt(withSecret = false) {
  if (!validIdentity()) return;
  const key = el('generator-key').value;
  if (withSecret && key.length < 32) {
    el('copy-status').textContent = 'Bitte einen Zugriffsschlüssel mit mindestens 32 Zeichen eingeben.';
    el('generator-key').focus();
    return;
  }
  const text = withSecret ? makePrompt(el('agent').value.trim()).replace('<AKTUELLEN_KEY_EINSETZEN>', () => key) : el('prompt-text').textContent;
  try {
    await navigator.clipboard.writeText(text);
    el('copy-status').textContent = withSecret ? 'Mit Schlüssel kopiert. Die Zwischenablage und der Agenten-Chat enthalten jetzt dein Secret.' : 'Vorlage ohne Schlüssel kopiert. Schlüssel und Aufgabe privat ergänzen.';
  } catch {
    el('copy-status').textContent = withSecret ? 'Kopieren fehlgeschlagen. Kein Schlüssel in der Vorschau angezeigt. Bitte erneut per Button versuchen.' : 'Kopieren nicht möglich. Die Vorlage rechts markieren und manuell kopieren.';
    if (withSecret) return;
    el('prompt-text').focus();
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el('prompt-text'));
    selection.removeAllRanges();
    selection.addRange(range);
  }
}
el('copy').addEventListener('click', () => copyPrompt(false));
el('copy-secret').addEventListener('click', () => copyPrompt(true));
el('ping').addEventListener('click', async () => {
  el('ping').disabled = true;
  try {
    const response = await fetch('/api/ping', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const text = await response.text();
    const ok = response.ok && text.trim() === 'OK';
    status(ok ? 'Instanz erreichbar. Telegram und Secrets werden erst beim Senden geprüft.' : 'Ping fehlgeschlagen. Deployment und Zugriffsschutz prüfen.', ok ? 'success' : 'error');
  } catch { status('Instanz nicht erreichbar. Verbindung und Deployment prüfen.', 'error'); }
  finally { el('ping').disabled = false; }
});

const STORAGE = 'agent-notify.preferences.v1';
let favorites = [];
function validIdentity() {
  const name = el('agent').value;
  if (!name.trim() || name.length > 40 || /[\p{Cc}\p{Zl}\p{Zp}\[\]]/u.test(name)) {
    el('copy-status').textContent = 'Bitte einen Namen mit maximal 40 Zeichen ohne Klammern oder Zeilenumbrüche wählen.';
    return false;
  }
  return true;
}
function renderFavorites() {
  el('favorites').replaceChildren(new Option(favorites.length ? 'Favorit auswählen …' : 'Noch keine Favoriten', ''));
  el('favorites').disabled = favorites.length === 0;
  el('delete-favorite').disabled = true;
  el('favorites-help').textContent = favorites.length ? `${favorites.length} gespeicherte Namen – wähle einen für deinen nächsten Chat.` : 'Noch keine Favoriten. Lege oben Emoji und Namen fest und klicke auf „★ Als Favorit speichern“.';
  favorites.forEach(name => el('favorites').add(new Option(name, name)));
}
function persistPreferences() {
  try {
    const data = { favorites };
    if (el('remember-key').checked) data.key = el('generator-key').value;
    window.localStorage.setItem(STORAGE, JSON.stringify(data));
    el('storage-status').textContent = el('remember-key').checked ? 'Schlüssel und Favoriten werden nur in diesem Browser gespeichert.' : 'Nur Favoriten gespeichert. Schlüssel wird nicht dauerhaft gespeichert.';
  } catch {
    el('storage-status').textContent = 'Browser-Speicher nicht verfügbar. Eingaben funktionieren nur bis zum Neuladen; bestehende Daten konnten möglicherweise nicht geändert werden.';
  }
}
function syncIdentity() {
  el('agent').value = [el('emoji').value, el('agent-name').value.trim()].filter(Boolean).join(' ');
  refresh();
}
function splitIdentity() {
  const value = el('agent').value.trim();
  const options = Array.from(el('emoji').options).map(option => option.value).filter(Boolean);
  const emoji = options.find(option => value.startsWith(option + ' '));
  el('emoji').value = emoji || '';
  el('agent-name').value = emoji ? value.slice(emoji.length).trim() : value;
}
el('emoji').addEventListener('change', syncIdentity);
el('agent-name').addEventListener('input', syncIdentity);
el('agent').addEventListener('input', splitIdentity);
for (const id of ['key', 'generator-key']) {
  el(id).addEventListener('input', () => {
    el(id === 'key' ? 'generator-key' : 'key').value = el(id).value;
    if (el('remember-key').checked) persistPreferences();
  });
}
el('remember-key').addEventListener('change', persistPreferences);
el('save-favorite').addEventListener('click', () => {
  if (!validIdentity()) return;
  const name = el('agent').value.trim();
  if (!favorites.includes(name)) favorites.push(name);
  favorites = favorites.slice(-30);
  renderFavorites();
  el('favorites').value = name;
  el('delete-favorite').disabled = false;
  el('favorites-help').textContent = `„${name}“ ist als Favorit hinterlegt.`;
  persistPreferences();
});
el('favorites').addEventListener('change', () => {
  el('delete-favorite').disabled = !favorites.includes(el('favorites').value);
  if (!favorites.includes(el('favorites').value)) return;
  el('agent').value = el('favorites').value;
  splitIdentity();
  refresh();
});
el('delete-favorite').addEventListener('click', () => {
  favorites = favorites.filter(name => name !== el('favorites').value);
  renderFavorites();
  persistPreferences();
});
el('clear-local').addEventListener('click', () => {
  // Clear only this app's data, never other same-origin storage.
  try {
    window.localStorage.removeItem(STORAGE);
    el('storage-status').textContent = 'Lokale Daten gelöscht. Bereits kopierte Prompts und Zwischenablagen werden dadurch nicht gelöscht.';
  } catch {
    el('storage-status').textContent = 'Speicher nicht erreichbar. Bitte Website-Daten in deinen Browser-Einstellungen löschen.';
  }
  favorites = [];
  renderFavorites();
  el('remember-key').checked = false;
  el('key').value = el('generator-key').value = '';
});
try {
  const raw = window.localStorage.getItem(STORAGE);
  const data = raw ? JSON.parse(raw) : {};
  if (Array.isArray(data?.favorites)) favorites = data.favorites.filter(name => typeof name === 'string' && name.trim() && name.length <= 40 && !/[\p{Cc}\p{Zl}\p{Zp}\[\]]/u.test(name)).slice(0, 30);
  if (typeof data?.key === 'string' && data.key.length >= 32 && data.key.length <= 4096) {
    el('key').value = el('generator-key').value = data.key;
    el('remember-key').checked = true;
    el('storage-status').textContent = 'Gespeicherten Zugriffsschlüssel aus diesem Browser geladen.';
  }
} catch {
  el('storage-status').textContent = 'Gespeicherte Daten nicht lesbar oder Speicher gesperrt. Ohne Speicherung fortfahren oder lokale Daten löschen.';
}
renderFavorites();
splitIdentity();
refresh();
