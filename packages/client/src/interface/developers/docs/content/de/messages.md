# Nachrichten

Ein Bot sendet, bearbeitet und löscht eigene Nachrichten, reagiert, heftet an und löscht mit **Nachrichten verwalten** auch die anderer.

## Eine Nachricht senden {#send-a-message}

@@0

- **Limits**: `GET /` listet sie für jeden Server (standardmäßig 2000 Zeichen, 5 Anhänge, 10 Embeds, 5 Antworten, 20 verschiedene Reaktionen pro Nachricht).
- **Idempotenz**: Sende einen Header `Idempotency-Key` mit eindeutigem Wert. Wird die Anfrage mit demselben Schlüssel wiederholt, geht die Nachricht nicht zweimal hinaus.
- **Stille Nachrichten**: `flags: 1` sendet ohne Benachrichtigungen.
- **Maskerade**: `masquerade: { name, avatar }` zeigt einen anderen Namen und Avatar auf der Nachricht (braucht Masquerade; `colour` braucht auch „Rollen verwalten“).
- **Komponenten**: Schaltflächen, Menüs und Layoutblöcke; nur Bots können sie senden. Siehe [Schaltflächen, Menüs und Formulare](/developers/docs/components).
- **Erwähnungen**: `<@user id>` erwähnt einen Benutzer, `<%role id>` eine Rolle (braucht „Rollen erwähnen“), `@everyone` erreicht jedes Mitglied, das den Kanal sieht, `@here` nur die, die gerade online sind (`@online` ist dasselbe); beide brauchen „Alle erwähnen“. Ohne die Berechtigung wird die ganze Nachricht mit `MissingPermission` abgelehnt; sie geht nicht ohne die Erwähnung raus. Auf einem selbst gehosteten Server mit `mass_mentions_enabled = false` gehen Rollen-, `@everyone`- und `@here`-Erwähnungen stattdessen ohne Benachrichtigung raus.
- **Formatierung**: fett, unterstrichen, Überschriften, Spoiler, farbiger Code und mehr, siehe [Formatierung](/developers/docs/messages#formatting).
- **Kanal-Links**: `<#channel id>` zeigt einen Link auf einen Kanal oder Thread. Er benachrichtigt niemanden.

## Antworten {#reply}

`replies` antwortet auf frühere Nachrichten, bis zu 5. `id` ist die Nachricht, `mention` sagt, ob ihr Autor erwähnt wird, und `fail_if_not_exists: false` sendet auch dann, wenn die Nachricht weg ist.

@@1

## Bearbeiten und löschen {#edit}

`PATCH /channels/{target}/messages/{msg}` nimmt `content`, `embeds` und `components`. Ein Bot bearbeitet nur eigene Nachrichten. `DELETE /channels/{target}/messages/{msg}` löscht eigene, oder jede mit „Nachrichten verwalten“. Eine Bearbeitung benachrichtigt nie erneut. `DELETE /channels/{target}/messages/{msg}/embeds` entfernt die Linkvorschauen einer Nachricht für alle und verhindert, dass sie zurückkommen; das darf, wer die Nachricht geschrieben hat, und jeder mit „Nachrichten verwalten“. Embeds, die ein Bot absichtlich gesendet hat, bleiben.

## Embeds {#embeds}

Ein Embed ist eine Karte unter der Nachricht. Senden braucht „Einbettungen senden“.

| Feld            | Bedeutung                                     |
| --------------- | --------------------------------------------- |
| `title`         | Titel                                         |
| `description`   | Text, mit Markdown                            |
| `url`           | Adresse, auf die der Titel zeigt              |
| `colour`        | Eine CSS-Farbe, etwa `#E0195F`                |
| `icon_url`      | Kleines Bild neben dem Titel                  |
| `media`         | ID einer hochgeladenen Datei, als Bild gezeigt |
| `image_url`     | Adresse eines großen Bildes                   |
| `thumbnail_url` | Adresse eines kleinen Bildes an der Seite     |
| `author`        | `name`, `url`, `icon_url`                     |
| `fields`        | Bis zu 25, je mit `name`, `value`, `inline`   |
| `footer`        | `text`, `icon_url`                            |
| `timestamp`     | Ein Datum, unten gezeigt                      |
| `progress`      | Live-Fortschrittsbalken, siehe unten          |

Die genauen Felder und Limits stehen in der [Referenz unten](/developers/docs/messages#post-channels-target-messages).

### Live-Fortschrittsbalken {#progress}

Ein Bot, der Musik spielt (oder alles mit einer Länge), sendet die Zeiten einmal in `progress`, und jede Zrzur-App zeichnet den Balken und bewegt ihn selbst, einmal pro Sekunde. Der Bot muss die Nachricht nicht mehr alle paar Sekunden bearbeiten.

@@2

- `started_at`: wann der Balken bei null stand, als ISO 8601 oder in Unix-Millisekunden. `duration_ms`: die ganze Länge, von 1 bis 86400000 (ein Tag). `paused_at`: gesetzt, solange pausiert ist.
- Springen: mit einem neuen `started_at` bearbeiten. Pause: `paused_at` setzen. Weiter: `paused_at` zurück auf `null` und `started_at` um die Pause verschieben. Ende: das Embed ohne `progress` senden.
- Ein Embed mit `progress` pro Nachricht, und es zählt nicht zum Textlimit der Embeds. Apps, die es noch nicht kennen, übergehen es; Apps, die den Live-Balken zeichnen, blenden einen Textbalken in der `description` aus.
- Das SDK baut es für dich: `Progress.start(219000)`, dann `.pause()`, `.resume()` und `.seek(60000)`.

## Anhänge {#attachments}

Eine Nachricht verweist per ID auf Dateien. Erst hochladen, dann senden. Jede ID geht einmal: Eine zweite Nutzung antwortet `404 NotFound`. Senden braucht „Dateien hochladen“. Eine Datei, die eine Person deinem Bot über die Option `Attachment` eines Befehls gegeben hat, ist von diesem Befehl schon verwendet; siehe [Slash-Befehle](/developers/docs/commands#attachments).

@@3

Größen und Typen stehen unter [Dateien](/developers/docs/files).

## Nachrichten lesen {#read-messages}

`GET /channels/{target}/messages` liefert 50 Nachrichten, mit `limit` bis zu 100. Lesen braucht „Kanal sehen“ und „Ältere Nachrichten lesen“.

| Query-Parameter | Bedeutung                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------- |
| `limit`         | 1 bis 100. Standard 50                                                                    |
| `before`        | Eine Nachrichten-ID: nur ältere Nachrichten                                               |
| `after`         | Eine Nachrichten-ID: nur neuere Nachrichten                                               |
| `sort`          | `Latest` (Standard, neueste zuerst) oder `Oldest` (älteste zuerst). `Relevance` antwortet `InvalidOperation` |
| `nearby`        | Eine Nachrichten-ID: Nachrichten um sie herum, sie selbst eingeschlossen. `before`, `after` und `sort` werden ignoriert |
| `include_users` | `true` fügt die Autoren hinzu                                                             |

Die Antwort ist eine Liste von Nachrichten. Mit `include_users=true` ist sie stattdessen ein Objekt: `{ "messages": [...], "users": [...], "members": [...] }`. `members` gibt es nur in Serverkanälen.

Um nach einem Neuverbinden aufzuholen, frage nach `after` deiner letzten Nachricht mit `sort=Oldest`: Du bekommst die nächsten Nachrichten der Reihe nach. Mit der Standardreihenfolge kämen die neuesten, und in der Mitte bliebe eine Lücke. Wiederhole mit der ID der letzten erhaltenen Nachricht, bis weniger als `limit` zurückkommen.

@@4

Textsuche ist nur für Menschen; Bots bekommen `IsBot`, denn sonst könnten sie lesen, was ihre Intents verbergen. Bots können angeheftete Nachrichten listen (siehe [Anheften und Reaktionen](/developers/docs/messages#pins-and-reactions)). Auch der Erwähnungseingang ist nur für Menschen.

## Massenlöschung {#bulk-delete}

`DELETE /channels/{target}/messages/bulk` löscht bis zu 100 Nachrichten auf einmal. Nachrichten, die älter als eine Woche sind, gehen nicht in Masse; lösche sie einzeln.

## Direktnachrichten {#direct-messages}

`GET /users/{target}/dm` öffnet den DM-Kanal mit einem Benutzer oder liefert ihn. Ob der Bot dort schreiben darf, hängt von Privatsphäre-Einstellungen und Blockierungen ab, siehe [Benutzer und Mitglieder](/developers/docs/users#privacy-limits).

## Referenz {#reference}

@@5

## Anheften und Reaktionen {#pins-and-reactions}

`PUT /channels/{target}/messages/{msg}/reactions/{emoji}` fügt die Reaktion des Bots hinzu, `DELETE` auf demselben Pfad entfernt sie. Das Emoji steht URL-kodiert im Pfad (`%F0%9F%91%8D` für Daumen hoch) oder als ID eines eigenen Emojis. `POST /channels/{target}/messages/{msg}/pin` heftet an. `POST /channels/{target}/search` mit `pinned: true` listet angeheftete Nachrichten. Andere Suche ist nur für Menschen: Bots bekommen `IsBot`, denn sonst könnten sie lesen, was ihre Intents verbergen.

## Umfragen {#polls}

Eine Nachricht kann eine Umfrage tragen (`poll` in der gesendeten Nachricht: eine Frage, 2 bis 10 Antworten, eine Dauer von 1, 4, 8, 24, 72, 168 oder 336 Stunden, eine oder mehrere Antworten wählbar). Zum Posten braucht es Nachrichten senden und Embeds senden. Umfragen werden pro Server-Installation eingeschaltet (`features.polls` in `GET /`); wo sie aus sind, antwortet das Senden einer Umfrage mit `FeatureDisabled`. `poll` einer Nachricht zeigt, wie viele jede Antwort gewählt haben; `poll.me` nennt die Antworten der lesenden Person.

Wer abgestimmt hat, geht nie an alle: Umfrage-Events (`MessagePollVoteAdd`, `MessagePollVoteRemove`, `MessagePollEnd`) tragen nur Zahlen. `/channels/{target}/messages/{msg}/polls/answers/{answer}/voters` (GET) listet seitenweise, wer eine Antwort gewählt hat, für alle, die die Nachricht lesen können (Kanal ansehen und Nachrichtenverlauf lesen); eine Stimme ist also für alle im Kanal sichtbar, die nachsehen. Bots können nicht abstimmen (`IsBot`); sie können Abstimmende lesen und eigene Umfragen beenden (`/channels/{target}/messages/{msg}/polls/end`, POST). Eine Stimme in einer beendeten Umfrage ergibt `PollEnded`.

## Formatierung {#formatting}

Nachrichtentext, Beschreibungen und Feldwerte von Embeds und `Text`-Komponenten nehmen dieselbe Formatierung, die Menschen tippen:

- `**bold**`, `*italic*` (oder `_italic_`), `__underline__`, `~~strikethrough~~` und kombiniert, etwa `__***~~all~~***__`.
- `# Title`, `## Section` und `### Heading` am Zeilenanfang; `-# small text` für eine kleine, gedämpfte Zeile.
- `> quote` zitiert eine Zeile; `>>> quote` zitiert alles danach bis zum Ende der Nachricht.
- `- item`, `* item` und `1. item` bilden Listen; zwei Leerzeichen davor rücken einen Eintrag ein.
- `||spoiler||` verbirgt Text, bis jemand darauf klickt.
- `[text](https://zrzur.com)` ist ein Link mit eigenem Text.
- `` `code` `` und Codeblöcke mit einer Sprache für die Hervorhebung (`js`, `python`, `json`…). `diff` färbt `-`- und `+`-Zeilen, `fix` schreibt den Block gelb, `ansi` färbt Text (siehe unten).
- `<t:1796151600:R>` zeigt einen Zeitpunkt in der Zeitzone und Sprache jedes Lesers. Der Buchstabe wählt die Form: `t`, `T`, `d`, `D`, `f`, `F`, `s`, `S` oder `R` (in 3 Tagen).
- `\` vor einem Zeichen schreibt das Zeichen selbst: `\*not italic\*`.

Menschen können außerdem `/shrug`, `/tableflip`, `/unflip`, `/me` und `/spoiler` tippen. Diese ändern ihren eigenen Text vor dem Senden und erreichen nie einen Bot; hat ein Bot einen Befehl mit demselben Namen, wird der Befehl des Bots benutzt.

### Farbiger Text {#ansi}

In einem Codeblock mit `ansi` färben Codes der Form ESC `[` Zahl `m` den Text danach: `30` bis `37` die Schrift (grau, rot, grün, gelb, blau, pink, türkis, weiß), `40` bis `47` den Hintergrund, `1` fett, `4` unterstrichen, `0` zurück zu normal. ESC ist das Zeichen `\u001b`.

@@6
