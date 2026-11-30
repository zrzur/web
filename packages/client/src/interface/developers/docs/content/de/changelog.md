# API-Änderungsprotokoll

Was sich an der Bot-API und an diesen Seiten geändert hat, das Neueste zuerst. Die Version ist die, die `GET /` in `zrzur` meldet.

@@0

Jeder Eintrag sagt, ob bestehende Bots sich ändern müssen. Ein Wegfall wird hier mit seinem Datum angekündigt, bevor er passiert. Verfolge es in einem Feedreader: [RSS-Feed](/developers/api-changelog.xml).

## @zrzur/sdk 2.2.0 {#sdk-2-2-0}

**Das SDK, nicht die API: für Bots, die die API selbst aufrufen, ändert sich nichts.** `@zrzur/sdk/bot` hat jetzt ein vollständiges Objektmodell für Bots. Bots, die auf 2.1 gebaut sind, laufen unverändert weiter.

- Neu: `Client` mit `GatewayIntentBits`, `Events` und Caches, Strukturen wie `Guild`, `GuildMember`, `Message` und `TextChannel`, `REST` und `Routes`, `SlashCommandBuilder` und die anderen Befehls-Builder, Layout- und Formular-Builder, `PermissionFlagsBits` und `PermissionsBitField`, Collector und Formatter.
- Eine Option, die Zrzur nicht hat, warnt einmal oder wirft einen Fehler und sagt, was du stattdessen nutzt.
- Siehe [SDKs](/developers/docs/sdk) und [Ein vollständiger Bot mit dem SDK](/developers/docs/tutorial-sdk-bot).

## Im nächsten Release {#upcoming}

**Am 2026-11-21 geschrieben und lokal getestet; noch nicht live auf `api.zrzur.com`.** Bestehende Bots laufen weiter: nichts davon entfernt ein Feld. Drei Verhaltensweisen ändern sich, markiert mit **Änderung**.

- **Jeder Bot kann die Verifizierung beantragen.** `POST /bots/{target}/verification` braucht keine 25 zählenden Server und keinen 30 Tage alten Bot mehr: Der Eigentümer braucht eine bestätigte E-Mail-Adresse und muss 16 oder älter sein. Server und Alter des Bots sehen stattdessen die Prüfer. `GET /bots/{target}/verification` antwortet jetzt auch mit `checks`, den Punkten, die das Team prüft, und eine abgelehnte Anfrage nennt die fehlenden in `not_eligible:`. Siehe [Serverlimit und Verifizierung](/developers/docs/applications#limits).
- **Die Links gehören zum Bot, und eine Anfrage lässt sich ändern.** `PATCH /bots/{id}` nimmt jederzeit `privacy_policy_url`, `terms_of_service_url`, `website_url` und `support_url`; eine Anfrage liest sie vom Bot und braucht jetzt eine Beschreibung im Profil des Bots. `PATCH /bots/{id}/verification` ändert die offene Anfrage, `DELETE` zieht sie zurück, und der neue Status `ChangesRequested` gibt sie mit der Notiz des Teams zurück (Antwort mit `"resubmit": true`, ohne Wartezeit). Ein verifizierter Bot kann erneut neue privilegierte Intents anfragen. Siehe [Serverlimit und Verifizierung](/developers/docs/applications#limits).
- **Das Banner eines Bots in seinem öffentlichen Profil.** `GET /bots/{target}/invite` antwortet mit `banner`, der ID des Profilbanners des Bots, wenn er eins hat. Ein GIF- oder animiertes WebP-Banner wird abgespielt.
- **Sicherheit: die OAuth2-Serverliste sagt, wer verwalten darf.** `GET /oauth2/@me/servers` listet jeden Server, auf dem die Person Mitglied ist, nicht die Server, die sie verwaltet. Jeder Eintrag hat jetzt `owner`, `can_manage` und `permissions` (serverweit, als Dezimalzahl in Textform), und `?manageable=true` listet nur die Server, die sie verwalten kann. Ein Bot-Dashboard muss `can_manage` prüfen und vor jeder Änderung noch einmal mit dem Bot-Token prüfen. Siehe [OAuth2](/developers/docs/oauth2#dashboards).
- **Änderung: serverweite Bits in Interaktionen kommen vom Server.** In `user_permissions` sind „Server verwalten“, „Mitglieder bannen“, Administrator und die anderen serverweiten Bits das, was die Person auf dem Server hat; eine Kanal-Überschreibung fügt sie nicht mehr hinzu und nimmt sie nicht mehr weg. Kanal-Bits folgen weiter dem Kanal.
- **Änderung: eine Installation gibt die Standardberechtigungen.** Eine Installation ohne `?permissions=` (`POST /bots/{target}/invite`, OAuth2) gibt dem Bot seine `default_permissions` über eine eigene Rolle, wie eine Installation aus dem Developer Portal. Wer installiert, gibt den Teil, den er selbst hat, mit Rollen verwalten. Ein ausdrückliches `?permissions=` wirkt wie bisher; `?permissions=0` gibt keine Rolle, und der Hinzufügen-Dialog sendet es, wenn alles abgewählt ist. Ohne Rollen verwalten fügt man den Bot ohne Rolle hinzu. Die OAuth2-Zustimmungsseite zeigt die Standardberechtigungen als Höchstmaß, wenn der Link keine nennt; die Zustimmung sendet keinen Wert, sodass jemand ohne Rollen verwalten den Bot ohne Rolle hinzufügt. Siehe [Starte deinen Bot](/developers/docs/getting-started#install-the-bot).
- **Eine abgelehnte öffentliche Antwort lässt die Interaktion offen.** Lehnt der Server eine öffentliche Antwort ab (der Bot darf im Kanal nicht schreiben), ist die Interaktion nicht verbraucht: beantworte sie erneut, zum Beispiel privat. Ebenso bei `UpdateMessage`. Eine aufgeschobene Antwort bleibt so öffentlich, wie sie aufgeschoben wurde: wird ihr Abschluss abgelehnt, bleibt sie aufgeschoben; behebe die Ursache (die Rechte des Bots im Kanal) und schließe sie erneut ab.
- **Änderung: ein gesperrter oder verbannter Besitzer stoppt seine Bots.** Ihre Tokens bekommen `401 InvalidSession` an der API, am Dateidienst und am Gateway, offene Verbindungen bekommen `Logout`, und sie werden keinem Server und keiner Gruppe hinzugefügt. Sie laufen wieder, wenn der Status des Besitzers wiederhergestellt ist.
- **Einen Bot löschen** nimmt ihn aus seinen Gruppen-DMs und schließt seine Verbindungen sofort.
- **Bots und abgelehnte Anfragen.** Ein Bot mit echtem Token wird nie durch die Adressregel für abgelehnte Anfragen gesperrt, und seine `403` zählen nicht dazu. Siehe [Rate-Limits](/developers/docs/rate-limits#limits).
- **Webhooks.** Ein neues Token und eine Testnachricht haben ein eigenes Kontingent, `webhook_manage`, 5 je 10 Sekunden und Webhook. Siehe [Webhooks](/developers/docs/webhooks#managing).
- **Bot-Namen mit Leerzeichen.** `POST /bots/create` und `PATCH /bots/{bot_id}` nehmen einen `name` mit einem Leerzeichen zwischen Wörtern („Liro Bot“): er wird der Anzeigename des Bots, sein Benutzername hat `_` statt der Leerzeichen (`Liro_Bot`). Ein Name ohne Leerzeichen wirkt wie bisher; ein doppeltes Leerzeichen oder eines am Rand wird abgelehnt (`FailedValidation`, Regel `format`).
- **Kleinere Korrekturen.** Ein unveränderter Befehlsabgleich sendet kein `ApplicationCommandsUpdate` mehr an jeden Server. `PATCH /bots/{bot_id}` prüft alles, bevor es etwas ändert, und lehnt unbekannte `default_permissions`-Bits ab. Der Dateidienst beantwortet ein zurückgesetztes Token mit `401 InvalidSession`. Gleichzeitig gesendete Folgenachrichten bleiben bei 5. Ein Bot, der einen Server verlässt, erscheint nicht mehr in dessen Apps-Liste. Die Discover-Bot-Anfragen antworten bei fremden Bots `404 NotFound`, wie jede andere Bot-Anfrage.
- **OpenAPI.** Das Dokument hat ein Sicherheitsschema `Bot Token` (`x-bot-token`), und ein MFA-Ticket steht zusätzlich zur Anmeldung, nicht statt ihrer.
- **Neue Seiten und Abschnitte.** [Webhooks](/developers/docs/webhooks); AutoMod, Soundboard, geplante Veranstaltungen, Beitrittseinstellungen und Server-Werkzeuge auf [Server](/developers/docs/servers#automod); Bühnen, Clips und Aufnahmen auf [Sprachanrufe](/developers/docs/voice#stages). Geplante Veranstaltungen sind als Bot-Funktion dokumentiert.
- **`@zrzur/sdk`.** Ein fehlschlagender asynchroner Ereignis- oder Collector-Handler geht an die Fehlerbehandlung des Clients, statt den Bot zu beenden; `login()` scheitert, statt ewig zu warten; Heartbeat alle 20 s und 60 s ohne Pong, wie auf der Seite [Gateway](/developers/docs/gateway); neues `off()`. Die ganze Liste steht im Changelog des SDK.

## Seit 26.0.0 {#since-26-0-0}

**Läuft auf `api.zrzur.com`, geprüft am 2026-11-14.** `GET /` meldet weiterhin `26.0.0`. Bestehende Bots laufen weiter: Nichts davon entfernt oder ändert ein Feld.

- **Gateway: Fortsetzen.** Jedes Paket nach `Ready` trägt `seq`, pro Sitzung ab 1 gezählt. Sende `Authenticate` mit `"resumable": true`, dann trägt `Ready` eine `session_id`. Nach einem Abbruch bleibt die Sitzung 2 Minuten erhalten, mit höchstens ihren letzten 1000 Ereignissen und 4 MiB davon. Sende auf einem neuen Socket als erste Nachricht `Resume`: Die Ereignisse nach `seq` kommen der Reihe nach, dann `Resumed`. Ist die Sitzung weg, kommt `InvalidSession` mit `"resumable": false`; sende dann `Authenticate` auf demselben Socket und hole per REST auf. `GET /gateway/schema` listet die Close-Codes und die Grenzen des Fortsetzens. Siehe [Gateway](/developers/docs/gateway#resume).
- **Ein Bot liest seine eigenen Einstellungen.** `GET /bots/{bot_id}` mit der eigenen ID und dem eigenen Token des Bots liefert seine `privileged_intents`. Die ID eines anderen Bots antwortet `IsBot`.
- **Klarere Intent-Ablehnungen.** Der Grund beim Schließen mit `4014` nennt, was der Server gelesen hat, etwa `Disallowed intents: MESSAGE_CONTENT (switched on: none)`. Kann der Server die Einstellungen des Bots nicht lesen, sendet er `InternalError` und schließt mit `1013`: Versuche es später erneut, halte nicht an.
- **Threads: eine reichere erste Nachricht.** `POST /channels/{target}/threads` nimmt `embeds` und `components` neben `content`, mit den Regeln des Nachrichtensendens: „Embeds senden“ gilt, und eine Rollenerwähnung ohne „Rollen erwähnen“ wird mit `403 MissingPermission` abgelehnt, und kein Thread bleibt. Siehe [Kanäle](/developers/docs/channels#threads).
- **„Nicht installiert“ antwortet 404.** `GET /channels/{target}` antwortet `404 NotFound` an alle, die nicht im Server des Kanals sind, wie der Server selbst und wie ein Kanal, den es nicht gibt. Mitglieder ohne Zugang bekommen weiterhin `403 MissingPermission`. Siehe [Fehler](/developers/docs/errors#not-installed).
- **Befehle in einer Direktnachricht.** Eine Person kann die globalen Befehle eines Bots, die keine Serverberechtigung brauchen, in ihrer Direktnachricht mit dem Bot nutzen.
- **Befehlsregeln pro Server.** Wer „Server verwalten“ und „Rollen verwalten“ hat, kann die Befehle einer App für Rollen, Mitglieder und Kanäle erlauben oder verbieten: `GET` und `PUT /servers/{server_id}/applications/{application_id}/permissions` sowie `PUT /servers/{server_id}/applications/{application_id}/commands/{command_id}/permissions`.
- **Umfragen, geplante Events, Soundboard und Bühnen.** Neue Routen und Gateway-Ereignisse, aufgelistet in der Referenz von [Nachrichten](/developers/docs/messages#polls), [Server](/developers/docs/servers), [Sprachanrufe](/developers/docs/voice) und in der [Ereignisreferenz](/developers/docs/events). Zwei neue Berechtigungen: `UseSoundboard` und `ManageSoundboard`. Umfragen, Weiterleiten und geplante Events werden pro Installation eingeschaltet (`features` in `GET /`); auf `api.zrzur.com` waren sie aus, als diese Seite geprüft wurde.
- **SDK 2.0.0 auf npm (2026-11-14).** `npm install @zrzur/sdk` installiert die offizielle Bibliothek ([@zrzur/sdk auf npm](https://www.npmjs.com/package/@zrzur/sdk)). Das SDK setzt für Bots standardmäßig fort, wartet ein `429` ab und wartet auf das Zurücksetzen, wenn ein Bucket leer ist. Siehe [SDKs](/developers/docs/sdk).

## Dokumentation, 2026-11-09 {#docs-2026-11-09}

Keine Änderung an der API. Diese Seiten sagen jetzt, was ein Bot-Autor durch Ausprobieren herausfinden musste:

- Die Dokumentation öffnet sofort, ohne Anmeldung und ohne auf eine Verbindung zu warten.
- [Ereignisreferenz](/developers/docs/events#channels): die Kanaltypen, und wie man eine Direktnachricht von einer Servernachricht unterscheidet.
- [Gateway](/developers/docs/gateway#intent-off): was zu tun ist, wenn ein privilegierter Intent aus ist, und wann ein Schalter zählt.
- [Ohne Bibliothek](/developers/docs/raw-http): Das Node-Beispiel sendet `intents: 33`, wie der Text und das Python-Beispiel.
- [Kanäle und Webhooks](/developers/docs/channels): einfaches HTTP zuerst, der Body von `POST /servers/{server}/channels` mit `private` und `category`, und die Regeln für die erste Nachricht eines Threads.
- [Slash-Befehle](/developers/docs/commands#attachments): wo die Datei einer `Attachment`-Option ankommt, und warum ihre ID nicht noch einmal gesendet werden kann.
- [Nachrichten](/developers/docs/messages#read-messages): Kanal-Links `<#id>`, die Antwort von `GET /channels/{target}/messages` und ihre Reihenfolge.
- [Übersicht](/developers/docs/overview#base-urls): eine Beispielantwort von `GET /`.
- [Fehler](/developers/docs/errors#not-installed): welche Antwort „der Bot ist nicht auf diesem Server“ bedeutet.
- Die Referenz nennt nur das Bot-SDK, und ihr Status-Abzeichen passt zur Prüfung darunter.

## 26.0.0 (2026-11-08) {#v26-0-0}

Die erste Zrzur-Version. Alles auf diesen Seiten beschreibt sie.

- **Interaktionen:** Slash-Befehle mit Optionen, Auswahlwerten, Unterbefehlen, übersetzten Namen und Autovervollständigung; Menübefehle für Nutzer und Nachrichten; Schaltflächen, Auswahlmenüs und Formulare; private, verzögerte und nachfolgende Antworten. Schaltflächen und Formulare funktionieren auch in einer Direktnachricht mit dem Bot.
- **Interaktionen über HTTP**, signierte Anfragen an deine eigene Adresse.
- **Gateway-Intents** legen fest, was eine Verbindung bekommt. `MESSAGE_CONTENT`, `SERVER_MEMBERS` und `PRESENCE` sind privilegiert und werden im Entwicklerportal eingeschaltet. `GET /gateway/schema` beschreibt jedes Ereignis.
- **Threads und Foren:** `POST` und `GET /channels/{target}/threads`, `PATCH /channels/{target}/thread`, mit den Berechtigungen `CreateThreads`, `CreateForumPosts` und `SendMessageInThreads`.
- **Über REST:** `POST /channels/{target}/typing`, und angeheftete Nachrichten über `POST /channels/{target}/search` mit `pinned: true`.
- **Webhooks:** Tokens erscheinen einmal, beginnen mit `zrzur_wh_` und lassen sich ersetzen.
- **Ratenlimits:** Ein `429`-Body hat `retry_after` in Millisekunden und `global`. Jeder Fehler hat einen festen `type`.
- **OAuth2** mit PKCE.

## Weiter {#next}

- [Status und Abdeckung](/developers/docs/coverage)
- [Fehler](/developers/docs/errors)
