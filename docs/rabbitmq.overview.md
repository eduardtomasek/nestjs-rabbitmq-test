---

# RabbitMQ — Komplexní technologický přehled

RabbitMQ je message broker implementující primárně protokol AMQP 0-9-1. Základní idea je jednoduchá: producenti nikdy neposílají zprávy přímo do fronty. Místo toho posílají zprávy do **exchange**, a ta je podle pravidel (bindings) routuje do jedné nebo více front. Consumer pak zprávy z fronty konzumuje.

Nejprve si vizualizujeme celkovou architekturu, pak projdeme každou vrstvu podrobně.## Základní primitiva

RabbitMQ pracuje s několika klíčovými koncepty. **Exchange** je entita, do které producenti publikují zprávy — exchange je pak routuje do front, streamů nebo dalších exchange. Typ exchange a vlastnosti bindingů určují logiku routování.

**Binding** je pravidlo routování — propojení mezi exchange a frontou (nebo jinou exchange). Binding má zdrojový exchange, cílovou frontu/exchange a volitelnou mapu argumentů, kterou některé typy exchange využívají.

**Queue** je seřazená kolekce zpráv s FIFO sémantikou. Zprávy jsou zařazovány na konec a vydávány ze začátku.

**Channel** je virtuální spojení uvnitř TCP připojení — otevírání nového TCP spojení pro každou operaci by bylo příliš nákladné, proto se jedna fyzická connection multiplexuje na mnoho channels.

**Virtual Host (vhost)** je logická separace — jako databáze v databázovém systému. Každý exchange, fronta a binding patří právě do jednoho vhostu.

---

## Typy Exchange a routování

Exchange může být různých typů, přičemž typ exchange řídí, jak se zprávy routují. RabbitMQ dodává několik typů: **Fanout**, **Topic**, **Direct**, **Default direct exchange**, a také pluginové typy jako Consistent Hashing Exchange nebo Headers exchange.

Tady jsou typy exchange vizuálně:**Direct exchange** routuje do front s přesnou shodou binding key. Binding key `"abc"` odpovídá pouze routing key `"abc"`. **Fanout exchange** routuje kopii každé zprávy do každé vázané fronty — routing key je zcela ignorován. **Topic exchange** používá pattern matching: `*` nahrazuje právě jeden segment oddělený tečkou, `#` nahrazuje nula nebo více segmentů. Binding pattern `"audit.events.#"` tak odpovídá `"audit.events"`, `"audit.events.users.signup"`, ale ne `"audit.users"`.

**Default exchange** je speciální předdefinovaný direct exchange s prázdným názvem — při deklaraci fronty ji RabbitMQ automaticky váže k default exchange s názvem fronty jako routing key. To umožňuje jednoduše posílat zprávy přímo do fronty jen podle jejího jména.

Pokročilé routing možnosti zahrnují také **exchange-to-exchange bindings** (E2E) — exchange může být vázán k jinému exchange, čímž vzniká víceúrovňová routing topologie. Zpráva se přitom routuje pouze jednou s ohledem na bindingy obou exchange najednou — nedochází k republishing. A **Alternate Exchange** — pokud exchange nemůže zprávu routovat (žádný odpovídající binding), může ji delegovat na alternativní exchange. To je užitečné při migracích topologie nebo při zachytávání neroutovatelných zpráv.

---

## Typy front

RabbitMQ nabízí tři datové struktury: **Classic Queue**, **Quorum Queue** a **Stream**.

**Quorum Queue** je moderní replikovaný typ fronty implementovaný přes Raft konsensus algoritmus — doporučená volba pro kritická data, kde záleží na konzistenci a dostupnosti. Od RabbitMQ 4.x je to jediný replikovaný typ fronty (Classic queue mirroring bylo odstraněno).

Quorum queues jsou navrženy pro situace, kde fronty existují dlouhodobě a jsou kritické — například příchozí objednávky v prodejním systému nebo hlasy ve volbách. Naopak nejsou vhodné pro dočasné fronty, scénáře s požadavkem na nejnižší latenci nebo fronty s miliony zpráv (tam se hodí Streams).

Přehled vlastností front:Klíčový rozdíl: u front každá zpráva existuje jen do okamžiku úspěšného doručení a acknowledgementu. U Streamů zprávy zůstávají a každý consumer si drží vlastní offset — umožňuje replay a paralelní čtení bez kompetice.

Důležité nastavení front při deklaraci: **Durable** (fronta přežije restart brokeru), **Exclusive** (používána pouze jedním připojením a smaže se při jeho zavření), **Auto-delete** (smaže se po odhlášení posledního consumera).

---

## Vlastnosti a chování front — co se dá nastavit

Fronty mají bohaté nastavení přes tzv. `x-arguments` nebo přes **policies** (doporučeno):

**TTL (Time-To-Live)** lze nastavit na úrovni celé fronty i individuální zprávy. Zpráva, která vyprší, je dead-lettered nebo zahozena. **Délkový limit** (`x-max-length`, `x-max-length-bytes`) omezuje maximální počet nebo objem zpráv — při překročení se podle nastavení overflow chování staré zprávy zahazují (drop-head) nebo nové odmítají (reject-publish).

**Priority Queue** — každé zprávě lze přiřadit prioritu. Fronta musí mít nastaveno maximální číslo priorit při deklaraci (doporučeno 1–10). Zprávy s vyšší prioritou jsou doručovány dříve.

**Lazy Queue** (historicky) — v moderních verzích RabbitMQ fronty aktivně přesouvají data na disk a drží v paměti pouze pracovní sadu. U Classic Queue v2 a Quorum Queue platí vždy.

**Policies** jsou administrativní nástroj pro hromadné nastavování vlastností — doporučují se před hardcodingem `x-arguments` v kódu, protože je lze měnit za chodu bez redeploymentu.

---

## Producer — možnosti a chování

Producenti posílají zprávy do exchange (v AMQP 0-9-1), přes linku (AMQP 1.0), do tématu (MQTT) nebo na různé cíle (STOMP). Producenti jsou typicky dlouhožijící — otevírají spojení při startu aplikace a publikují přes celou dobu života.

Klíčové možnosti producenta:

**Mandatory flag** — pokud zprávu nelze routovat do žádné fronty a mandatory je `true`, zpráva je vrácena producentovi. Pokud je `false` (výchozí), zpráva je zahozena nebo přesměrována do Alternate Exchange.

**Publisher confirms** — mechanismus potvrzení: broker potvrdí (`ack`) nebo odmítne (`nack`) přijetí zprávy. U Quorum Queue je confirm vydán až po replikaci na kvorum uzlů — garantuje bezpečné uložení.

**Vlastnosti zprávy** (nastavuje producent): `delivery_mode` (1 = transient, 2 = persistent/trvalá), `priority`, `message_id`, `correlation_id`, `reply_to` (pro RPC pattern), `expiration` (per-message TTL), `type` (aplikační string jako `"orders.created"`), `headers` (libovolná mapa), `content_type`, `content_encoding`.

**Transient vs Persistent zpráva**: trvalá zpráva (`delivery_mode=2`) přežije restart brokeru (pokud je fronta durable). Přechodná zpráva je rychlejší, ale při restartu se ztratí.

---

## Consumer — možnosti a zpracování

Consumer se registruje na frontu a RabbitMQ mu tlačí zprávy (push API). Alternativou je polling přes `basic.get`, ale ten se **silně nedoporučuje** — je extrémně neefektivní pro systémy, kde jsou fronty čas od času prázdné.

**Acknowledgement mód** — consumer si volí mezi automatickým (fire and forget, zpráva se smaže hned při doručení) a manuálním (zpráva čeká na `ack` nebo `nack`).

**Prefetch / QoS** — s manuálním ackováním lze omezit počet zpráv "in-flight" (doručených ale ještě nepotvrzených). Chrání consumera před přetížením. Například `prefetch=10` znamená, že broker nepošle consumerovi více než 10 nepotvrzených zpráv najednou.

**Single Active Consumer** — zajišťuje, že v daný moment aktivně konzumuje z fronty jen jeden consumer. Ostatní čekají jako záloha. Garantuje ordering i při více instancích consumera.

**Consumer Priority** — consumerům lze přiřadit priority; broker preferuje consumery s vyšší prioritou pro doručování zpráv, dokud jejich kapacita (prefetch) není vyčerpána.

**Zpracování — různé strategie:**

Po jednom (výchozí push model s prefetch=1) — každý consumer dostává zprávy postupně a broker čeká na ack. Vhodné pro zpracování, kde záleží na pořadí nebo kde je zpracování náročné a nechceme consumer zahltit.

Dávkové zpracování — consumer nastaví vyšší prefetch (např. 50 nebo 100), stáhne dávku zpráv, zpracuje je ve skupině (třeba batch insert do DB) a pak potvrdí celou dávku. Zvyšuje throughput, ale při pádu consumera se vrátí celá dávka.

Paralelní zpracování — více consumerů na jedné frontě kompetuje o zprávy (competing consumers pattern). Škálování je triviální: přidáme instance.

---

## Dead Letter Exchange (DLX)

Dead lettering je jeden z nejdůležitějších mechanismů pro robustní systémy. Zpráva se stane "dead letter" ve čtyřech situacích:

Zpráva je negativně potvrzena (`nack` nebo `reject`) s `requeue=false`, vyprší jí TTL, fronta je plná a zpráva je zahozena, nebo (u Quorum Queue) je překročen delivery limit (poison message protection).DLX se konfiguruje přes policies (`dead-letter-exchange`, `dead-letter-routing-key`) nebo jako `x-arguments` při deklaraci fronty — policies jsou silně doporučeny, protože je lze měnit za chodu.

Každá dead-lettered zpráva nese `x-death` header (AMQP 0-9-1) nebo `x-opt-deaths` message annotation (AMQP 1.0) s historií: z které fronty pochází, důvod, kolikrát se tak stalo a kdy poprvé/naposledy. Zpráva může být dead-lettered vícekrát.

Pozor na **dead letter cyklus** — pokud DLX routuje zprávy zpět do původní fronty, RabbitMQ detekuje cyklus a zprávu zahodí (pokud nebyla v průběhu odmítnuta).

**At-least-once dead lettering** — speciální funkce Quorum Queue, kde jsou dead letter zprávy republishovány s publisher confirms, čímž se zajistí bezpečné doručení i v clusteru.

Typické vzory pro DLQ: **Inspect & Retry** (konzument DLQ analyzuje zprávu, opraví a pošle znovu), **Alerting** (konzument DLQ generuje alarm), **Parking Lot** (zprávy se archivují pro manuální review).

---

## Typické use cases

### Malé projekty

**Task Queue (Work Queue)** — nejjednodušší vzor. Jedna fronta, jeden nebo více workerů. Producer posílá úlohy (e-mail, resize obrázku, PDF generování), workers je zpracovávají. Stačí Default Exchange, jedna fronta, prefetch=1, manuální ack.

**Simple Pub/Sub** — Fanout exchange, každá služba má vlastní frontu. Při události (nový uživatel) se publikuje zpráva a všechny zainteresované služby dostanou kopii. Jednoduché, žádná routing logika.

**Scheduled/Delayed messaging** — využití TTL + DLX jako delay mechanismus: zpráva se pošle do "holding" fronty bez consumerů, vyprší po nastavené době a dead-letteringem přejde do pracovní fronty. Jednoduchý způsob bez pluginu.

### Enterprise projekty

**Event-Driven Architecture s Topic Exchange** — každý doménový event (orders.eu.created, payments.completed) se routuje přes topic exchange. Různé subsystémy (notifikace, billing, warehouse) mají vlastní fronty s binding patterny. Nové subsystémy se přidávají bez změny producentů.

**Priority Queue pro SLA** — premium zákazníci dostávají zprávy s vyšší prioritou, standard zákazníci s nižší. Jeden pool workerů, ale premium requesty jsou zpracovány dřív.

**Saga Pattern** — distribuovaná transakce rozdělená do kroků. Každý krok posílá výsledek do další fronty, při selhání posílá kompenzační zprávu zpět. RabbitMQ slouží jako spolehlivý dopravní mechanismus mezi kroky.

**CQRS + Event Sourcing** — Streams jako immutable audit log. Commands jdou přes Quorum Queues (zaručená at-least-once delivery), events se zapisují do Streamů (přehratelné, mnoho consumerů).

**Retry s exponential backoff** — sada front s různými TTL (5s, 30s, 5min, 30min), každá dead-letteruje do další. Zprávy "čekají" stále déle před dalším pokusem. Consumer úspěšné zprávy ackuje, neúspěšné nackuje s `requeue=false`.---

## Reliability a data safety — souhrn

Pro zajištění spolehlivosti musí aplikace kombinovat: **durable exchange + durable queue + persistent messages + publisher confirms + manual consumer acknowledgements**. Každý z těchto mechanismů chrání jinou část cesty — bez jejich kombinace existují mezery.

Několik důležitých detailů na závěr:

**Prefetch a throughput** — příliš nízký prefetch (1) zaručuje nejférovější distribuci, ale snižuje throughput. Příliš vysoký prefetch může zahltit pomalého consumera. Optimální hodnota závisí na době zpracování a počtu consumerů — typicky 10–50 pro I/O bound operace.

**Channels vs Connections** — publishers a consumers by měli mít oddělené channels (ideálně i connections). Sdílení channel mezi producenty může způsobit problémy, protože channel je sekvenční.

**Delivery timeout** — RabbitMQ vyžaduje potvrzení zprávy v nastaveném čase. Pokud consumer zprávu v čase nepotvrdí, připojení může být ukončeno. Nastavitelné přes `consumer_timeout`.

**Poison messages** — u Quorum Queue lze nastavit `delivery-limit`, po jehož překročení je zpráva automaticky dead-lettered místo opakovaného doručování do nekonečna. Klasická ochrana před "jedovatými" zprávami, které způsobují crash consumera.

**Clustering a Virtual Hosts** — v produkci se RabbitMQ provozuje jako cluster. Quorum Queues jsou replikované přes Raft, každá zpráva musí být potvrzena kvorem uzlů. Virtual Hosts oddělují prostředí (dev/staging/prod) nebo tenanta v multi-tenant systému.

Celkově je RabbitMQ velmi flexibilní broker — od jednoduché task queue po složité event-driven systémy s garantovaným doručením, retry logikou a dead letter zpracováním. Intuice je: **exchange jako inteligentní router, queue jako odolný buffer, consumer jako zpracovatel s potvrzením**.
