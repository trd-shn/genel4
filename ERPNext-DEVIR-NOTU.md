# ERPNext – sohbet devir notu

Son güncelleme: 15 Aralık 2026. Bu not, başka bir sohbette çalışmaya kaldığı yerden devam etmek içindir. **Şifre, erişim anahtarı ve özel bağlantı içermez.** Önce durumu kullanıcıyla doğrula; aşağıdaki kurulum kullanıcının Windows bilgisayarındadır, bu GitHub deposunda çalışan bir ERPNext sunucusu değildir.

## İletişim tercihleri

- Kullanıcı Türkçe konuşuyor; yanıtlar mümkün olduğunca **kısa, net ve adım adım** olmalı.
- Bilgisayarda yapacağı işlemleri birer adım göster, ekran görüntüsü veya sonucu bekle. Teknik kavramları sade anlat. Kullanıcı her gün komut yazmak istemiyor; tek tıkla açılan, mümkün olduğunca otomatik ve kolay bir çözüm istiyor. İlk kurulum/izinler, güvenlik, yedeklerin izlenmesi ve gerektiğinde bakımın yine gerekli olabileceğini dürüstçe açıkla.
- İstemediği sürece çalışma alanını/dosyaları otomatik açma. İstediğinde sesli yanıt verilebilir; sonrasında Windows 10 Türkçe diktesi desteklenmediği için Google Dokümanlar'ın Türkçe sesle yazması alternatif olarak anlatıldı.
- Hata veya belirsizlikte kesin konuşma; sorunsuzluk, ücretsiz entegrasyon veya yasal uyumluluk garantisi verme. Daha önce fazla kesin öneriler verildi ve düzeltildi.

## İhtiyaç ve iş modeli

- Bir işletmede iki faaliyet alanı var: **Herteldenshop (e-ticaret)** ve **Taş Gayrimenkul**. Kullanıcının son açıklamasına göre bunlar **iki ayrı tüzel şirket değil, tek şirketin faaliyetleri**.
- İki ortak: **Şahin** ve **Muhammet**. Üç bilgisayar / yaklaşık üç kullanıcı ve telefon erişimi isteniyor; kullanıcı sayısını ortak sayısıyla karıştırma.
- Şahin'in Herteldenshop'ta %75 hissesi; Muhammet'in gayrimenkulde %75 hissesi olduğu belirtildi. **Bu yüzdelerin kâr, sermaye ve/veya gider oranlarından hangisine ait olduğu henüz netleştirilmedi.** Kalan payı veya diğer oranların aynı olduğunu varsayma. Her faaliyet için oranlar farklı olabilir.
- Su, elektrik gibi ortak dükkân giderleri için iki ortak arasında %50–%50 denildi. Giderin önce faaliyetler arasında nasıl bölüştürüleceği henüz net değil.
- İstenenler: mal alışı/satışı ve stok, müşteri/tedarikçi cari takibi, faaliyetlere göre ayrı ve toplam gelir-gider görünümü, her ortağın şirket için ödediği / aldığı tutar ve kalan bakiyesi. Faaliyet bazlı sermaye, gider ve kâr paylaşımı da konuşuldu; ortakların kişisel harcaması ile şirket harcaması ve sermaye/borç/geri ödeme birbirine karıştırılmamalı.
- İş yükü tahminen günde en fazla 10 fatura; ofisteki kullanıcılar ve telefonlardan güvenli ortak takip isteniyor. ikas entegrasyonu istenebilir. E-fatura / Türkiye yerel uyumluluğu ve ortak paylarının otomatik hesaplanması henüz doğrulanmadı; hazır veya ücretsiz varsayılmamalı. Yasal/muhasebesel uygulama için gerektiğinde mali müşavir görüşü önerilmeli; kullanıcı şimdilik önceliğin şirket içi takip olduğunu belirtti.
- ERPNext'te tek şirket altında **maliyet merkezleri** ile faaliyetleri ayırma yönünde ilerleniyor. Bu, ortaklık paylarını kendiliğinden otomatik hesaplamaz; özel rapor/uyarlama gerekebilir. Tek şirket altında mükerrer gerçek şirketler açılmamalı; stok alışı anında her zaman gider değildir. Resmi konsolidasyon ile yönetim raporunu karıştırma.

## Kullanıcının bilgisayarındaki kurulum

- Windows 10 Home Single Language 22H2, yaklaşık **8 GB RAM**, SSD'de kurulum öncesi yaklaşık 110 GB boş alan. Windows 10'un normal güvenlik desteği sona erdi; gerçek verilerden önce güncel ve desteklenen güvenlik planı değerlendirilmeli.
- WSL ve Ubuntu 26.04.1 LTS kuruldu; Ubuntu paketleri güncellendi. Ubuntu ortamında WSL'ye ayrılmış bellek yaklaşık 3,8 GiB olarak görüldü. Docker Engine ve Docker Compose, Docker'ın Ubuntu için resmi deposundan kuruldu. `hello-world` testi başarılı.
- Frappe'nin `frappe_docker` deposu Ubuntu ev dizinine klonlandı. `pwd.yml` içerisindeki yayınlanan 8080 portu **127.0.0.1:8080:8080** olarak değiştirildi; mevcut kurulum bu nedenle aynı bilgisayardaki tarayıcıyla sınırlı bir denemedir. İşletmeyi internete açmak veya ağ erişimini etkinleştirmek için hazır değildir; port yönlendirmesi yapma.
- Deneme imajları indirildi; ERPNext imaj sürümü `v16.63.0`, MariaDB `11.8`, Redis `6.2-alpine`. `sudo docker compose -f pwd.yml up -d` çalıştırıldı. `create-site` konteyneri son kontrolde `Exited (0)` idi; bu tek seferlik site oluşturma görevinin başarıyla bittiğini gösterir. Site Windows tarayıcısında `http://localhost:8080` üzerinden açıldı.
- **Önemli:** Kullanılan `pwd.yml`, Frappe'nin deneme yapılandırmasıdır; bilinen varsayılan kimlik bilgileri/veritabanı şifreleri kullanır. İçerideki kullanıcı şifreleri, yapılandırma değişiklikleri, üretime uygun güvenlik, güncellemeler, geri yükleme ve yetkilendirme doğrulanmadı. Bu yapılandırmayı gerçek işletme verisi için güvenli veya üretime hazır ilan etme. ERPNext'i doğrudan internete açma.
- İndirme/açma sırasında bilgisayar ciddi yavaşladı; Görev Yöneticisi'nde bir anda CPU %92, bellek %90 görüldü. `wsl --shutdown` ile tüm WSL oturumları durdurulunca rahatladı, daha sonra yeniden açılarak kurulum tamamlandı. Yavaşlamanın kesin nedeni kanıtlanmadı. `wsl --shutdown` tüm Linux oturumlarını ve konteynerleri durdurur; önce kullanıcıyı uyar. Bilgisayar kapalı/uykudayken sunucu da erişilemez. Windows 10 + WSL + 8 GB ortamında 3 kullanıcılı üretim performansı henüz test edilmedi.
- Windows üzerindeki uygulamalara veya kullanıcının bilgisayarına Arena üzerinden doğrudan erişimimiz yok; kullanıcı komutları kendi bilgisayarında çalıştırıp ekran görüntüsü gönderiyor.

## Kurulum sihirbazı ve son ekran

- ERPNext ilk açılış sihirbazında Türkçe ve Türkiye görüldü; kullanıcıya Europe/Istanbul ve TRY seçmesi söylendi ve sonraki adıma geçildi. Bu iki değerin seçildiğini ayrıca doğrula.
- Şirket adı `herteldenshop`, kısaltma `HS`, hesap planı `Turkey - Chart of Accounts`, mali yıl başlangıcı ekranda `01-01-2026` idi. Sihirbaz tamamlandı ve Türkçe Muhasebe ekranı açıldı. Bu hesap planının resmi kullanım uygunluğu doğrulanmış değil.
- Sonrasında Muhasebe → Kurulum → **Maliyet Merkezleri Grafiği** açıldı; ağaçta mevcut şirket/maliyet merkezi düğümleri göründü. Sağ üstten **Yeni Maliyet Merkezi** penceresi açıldı. Formda ad, Grup onay kutusu, isteğe bağlı kod ve şirket yer alıyor.
- Kullanıcının ekranında maliyet merkezi ağacında `E-Ticaret - Herteldenshop` ve `Gayrimenkul - Taş` oluşturulmuş ve görünür durumda; `Ana Kategori` de mevcut. Su ve elektrik gibi giderler için `Ortak Giderler` maliyet merkezi oluşturulması önerildi ve kullanıcı eklediğini bildirdi. Maliyet merkezi tek başına ortaklara %50 paylaşım yapmaz; raporlama/dağıtımın ayrıca ayarlanıp test edilmesi gerekir.
- Kullanıcı canlı kullanmak istediğini söyledi, fakat henüz gerçek müşteri, stok veya fatura bilgisi girmediğini belirtti. Daha sonra örnek işlemler konuşuldu ama gerçek işlem girildiğine dair doğrulama yok. Gerçek veriler öncesinde güvenli kurulum ve yedeklemenin kurulup denenmesi gerektiği konuşuldu.

## Yedekleme, süreklilik ve sonraki işler

- Mevcut veritabanı ve belgeler kullanıcının bilgisayarındaki Docker volume'lerinde / Ubuntu WSL ortamında yerel tutulur. Bilgisayar arızalanırsa harici yedek yoksa veri kaybı olabilir. Yalnızca veritabanını veya canlı veritabanı dosyalarını kopyalamak yeterli değildir; ERPNext yedeği, ilişkili belgeler/özel dosyalar ve kurtarma için gereken yapılandırma ele alınmalı.
- Kullanıcı **Google Drive'a otomatik yedekleme** istiyor. Henüz kurulmadı, hiçbir yedek doğrulanmadı. Sohbetteki Drive bağlantısının etkin olması, kullanıcının Windows'unda otomatik zamanlanmış yedekleme kurulduğu anlamına gelmez.
- Gerçek veri öncesi güvenli bir yöntem seç: düzenli tarihli yedekler; mümkünse istemci tarafında şifreleme ve kurtarma anahtarını ayrı/güvenli saklama; zamanlama için PC/ERPNext ve internetin açık olması, hata ve depolama kotası takibi; Drive'a başarıyla ulaştığını doğrulama; başka bir ortamda test geri yüklemesi. Sadece senkronizasyon silinmeye/bozulmaya karşı bağımsız, sürümlü yedeğin yerine geçmez. Mümkünse ayrıca çevrimdışı veya başka bağımsız kopya bulundur. Drive/ERPNext kimlik bilgilerini sohbet veya Git'e yazdırma.
- `ERPNext-Ac.cmd` kullanıcı için Windows'ta tek tıkla açma kolaylığı olarak hazırlandı: Ubuntu'da mevcut Docker Compose yapılandırmasını başlatır, gerekirse sudo şifresini kullanıcıdan ister, yerel siteyi bekler ve varsayılan tarayıcıyı açar. İlk sürüm çalışınca pencere kapandı ve kullanıcı bağlantı koptuğunu bildirdi; bunun nedeninin WSL'nin durması olduğu kesinleşmedi. Güncel sürüm WSL oturumunu açık tutmayı dener ve pencerenin kapatılmamasını ister; kullanıcı bilgisayarında henüz test edilmedi. Şifre saklamaz. Mevcut deneme kurulumunu güvenli üretim sistemine dönüştürmez, yedek oluşturmaz ve başka cihazlara erişim açmaz.
- Kullanıcının diğer bilgisayarları ve telefonları için ayrı kullanıcı/izinler, güvenli yerel erişim ve gerekirse güvenli uzaktan erişim ayrıca kurulmalı; henüz yapılmadı. Bilinen deneme şifresini ve yapılandırmasını ağa açma. Canlı kullanım için Windows 10 güvenliği, sistemin yeniden başlatılınca davranışı, uyku ayarları, düzenli bakım ve güç kesintileri değerlendirilmeli.
- İkas entegrasyonu teknik olarak API üzerinden geliştirilebilir; kullanıcının planı/izinleri ve varsa hazır bağlayıcı, lisans, maliyet, sürüm uyumu ve gerçek testler önceden doğrulanmalı. Sıfır maliyet veya kusursuz çalışma sözü verme.
- Başka sohbette önce yukarıdaki son ekranı ve kullanıcının önceliğini doğrula; sonra tek seferde bir işlem yaptır. Silme, yeniden kurma veya volume kaldırma gibi veri kaybı riski taşıyan işlemleri açık onay ve yedek kontrolü olmadan yaptırma.
