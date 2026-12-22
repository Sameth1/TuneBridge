# App Store Connect: text and answers

Limits: name 30, subtitle 30, keywords 100, promotional text 170 characters. Other companies' names stay out of the
name, subtitle and keywords (guideline 2.3.7); the description may say which services the app works with.

## English (primary)

- **Name:** TuneBridge: Share Music
- **Subtitle:** One song link for every app
- **Keywords:** `song,link,converter,track,album,friends,send,open,match,find,streaming,universal,shortcut`
- **Promotional text:** Send one link and let everyone open the song in the music app they already use. No account, no ads.
- **Description:**

  Your friend uses a different music app. Send them a link they can open anyway.

  TuneBridge takes a song or album link from Apple Music, Spotify, YouTube Music, YouTube, Deezer or SoundCloud and finds it on the others. You send one TuneBridge link, and everyone opens the song in their own app.

  • Tap Share in your music app and choose TuneBridge
  • Send or copy the link without leaving the song
  • Paste a link you received to open it in your own app
  • Use the Shortcuts action in your own automations
  • Keep recent searches on your device, only if you turn them on

  When an exact match is not available, TuneBridge shows the closest song by name or opens a search, and says which one it is.

  No account, no ads and no analytics. TuneBridge does not play or download music; listening happens in the music service you choose, under its own terms. TuneBridge is independent and not affiliated with these services.

## Türkçe

- **Ad:** TuneBridge: Müzik Paylaş
- **Alt başlık:** Tek link, her müzik uygulaması
- **Anahtar kelimeler:** `şarkı,bağlantı,dönüştürücü,albüm,arkadaş,gönder,aç,bul,eşleştir,dinle,kestirme,evrensel`
- **Tanıtım metni:** Tek bağlantı gönder, herkes şarkıyı zaten kullandığı müzik uygulamasında açsın. Hesap yok, reklam yok.
- **Açıklama:**

  Arkadaşın başka bir müzik uygulaması mı kullanıyor? Ona yine de açabileceği bir bağlantı gönder.

  TuneBridge; Apple Music, Spotify, YouTube Music, YouTube, Deezer veya SoundCloud’dan bir şarkı ya da albüm bağlantısı alır ve onu diğerlerinde bulur. Sen tek bir TuneBridge bağlantısı gönderirsin, herkes şarkıyı kendi uygulamasında açar.

  • Müzik uygulamanda Paylaş’a dokunup TuneBridge’i seç
  • Şarkıdan çıkmadan bağlantıyı gönder veya kopyala
  • Sana gelen bağlantıyı yapıştırıp kendi uygulamanda aç
  • Kestirmeler eylemini kendi otomasyonlarında kullan
  • İstersen son aramalarını yalnızca cihazında sakla

  Birebir eşleşme yoksa TuneBridge ada göre en yakın şarkıyı gösterir ya da arama açar ve hangisi olduğunu belirtir.

  Hesap, reklam ve analitik yok. TuneBridge müzik çalmaz veya indirmez; dinleme, seçtiğin müzik servisinde o servisin koşullarıyla gerçekleşir. TuneBridge bağımsızdır ve bu servislerle bağlantısı yoktur.

## Form answers

| Field | Answer |
| --- | --- |
| Category | Music (secondary: Utilities) |
| Privacy policy URL | https://tunebridgeapp.com/privacy.html |
| Support URL | https://tunebridgeapp.com/support.html |
| Age rating | Answer "none" throughout: no user content, no web browsing, no ads |
| Sign-in required for review | No |
| Encryption | Only HTTPS; already declared in Info.plist |
| Content rights | The app shows third-party song names and cover art. Answer this question yourself. |
| App privacy | See the note below |

**App privacy.** The app has no accounts, analytics or advertising. The server's host keeps request logs (IP address and
the requested address, which contains the song link) for a limited time. Apple counts data as collected when it is kept
longer than needed to answer the request, so check how long the host keeps logs before choosing *Data Not Collected*.

## Notes for the reviewer

> No account is needed. To test the main feature: open a song in Apple Music, tap Share, choose TuneBridge (enable it
> under More the first time). The native share extension shows the song and sends or copies one link. In the app, paste
> https://music.apple.com/us/song/594786564 and tap Create link. The app also adds a "Create TuneBridge Link" action to
> the Shortcuts app. TuneBridge does not stream, play or download any audio; it only opens the official app or site of
> the service the user picks.

## Screenshots

`node tools/store-screenshots.mjs` draws them from the real interface with a made-up song and cover, because guideline
2.3.9 requires rights to everything shown. Replace them with device screenshots if the interface differs on a device.
