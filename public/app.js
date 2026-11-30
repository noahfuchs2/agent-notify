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
el('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(el('prompt-text').textContent);
    el('copy-status').textContent = 'Kopiert! Schlüssel und Aufgabe erst privat ergänzen. GET-Modus muss aktiviert sein.';
  } catch {
    el('copy-status').textContent = 'Kopieren nicht möglich. Die Vorlage rechts markieren und manuell kopieren.';
    el('prompt-text').focus();
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el('prompt-text'));
    selection.removeAllRanges();
    selection.addRange(range);
  }
});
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
refresh();
