import type { Lang } from '@/lib/i18n';

export type LegalKind = 'terms' | 'privacy';
export type LegalBlock =
  | { kind: 'meta' | 'text' | 'heading'; text: string }
  | { kind: 'list'; items: string[] };
export type LegalDoc = { title: string; blocks: LegalBlock[] };

/** Terms of use and privacy policy in every language of the sign-in screen, as the owner wrote them. */
export const LEGAL_DOCS: Record<Lang, Record<LegalKind, LegalDoc>> = {
  "uk": {
    "terms": {
      "title": "Умови використання FLASH",
      "blocks": [
        {
          "kind": "meta",
          "text": "Останнє оновлення: 2 січня 2027 року"
        },
        {
          "kind": "text",
          "text": "Ласкаво просимо на платформу FLASH — сервіс для створення, публікації та перегляду коротких відео. Реєструючись або входячи в обліковий запис, ви погоджуєтеся з цими Умовами використання."
        },
        {
          "kind": "heading",
          "text": "1. Обліковий запис та реєстрація"
        },
        {
          "kind": "list",
          "items": [
            "Для доступу до функцій сервісу ви можете створити обліковий запис за допомогою електронної пошти або увійти через сторонні сервіси (Google, Telegram).",
            "Ви несете відповідальність за збереження конфіденційності вашого пароля та за всі дії, що відбуваються під вашим обліковим записом.",
            "Ви зобов'язуєтеся надавати достовірну інформацію під час реєстрації."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Контент користувачів та правила поведінки"
        },
        {
          "kind": "list",
          "items": [
            "Ви зберігаєте права на відео та інший контент, який завантажуєте на FLASH, але надаєте сервісу невиключну ліцензію на його показ, зберігання та відтворення в межах роботи платформи.",
            "Заборонено публікувати: контент, що порушує авторські права, містить мову ворожнечі, насильство, порнографію, шахрайство, спам або порушує чинне законодавство.",
            "Адміністрація FLASH залишає за собою право видаляти будь-який контент або блокувати облікові записи без попереднього повідомлення у разі порушення цих правил."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Відмова від відповідальності та зміни умов"
        },
        {
          "kind": "list",
          "items": [
            "Сервіс надається за принципом «як є» (as is). Ми не гарантуємо безперебійну роботу платформи без технічних збоїв.",
            "Ми можемо оновлювати ці Умови використання. Продовження використання сервісу після внесення змін означає вашу згоду з новою редакцією."
          ]
        },
        {
          "kind": "heading",
          "text": "4. Контакти"
        },
        {
          "kind": "text",
          "text": "З усіх питань, пов'язаних із роботою сервісу, звертайтеся за адресою: [support@ваш-домен.com]."
        }
      ]
    },
    "privacy": {
      "title": "Політика конфіденційності FLASH",
      "blocks": [
        {
          "kind": "meta",
          "text": "Останнє оновлення: 2 січня 2027 року"
        },
        {
          "kind": "text",
          "text": "Ця Політика конфіденційності пояснює, які дані збирає платформа FLASH, як ми їх використовуємо та захищаємо."
        },
        {
          "kind": "heading",
          "text": "1. Які дані ми збираємо"
        },
        {
          "kind": "text",
          "text": "Під час реєстрації, входу та використання сервісу ми можемо обробляти такі дані:"
        },
        {
          "kind": "list",
          "items": [
            "Дані облікового запису: ім'я користувача, адреса електронної пошти (email), зашифрований пароль.",
            "Дані при вході через сторонні сервіси (Google, Telegram): ім'я, фото профілю (аватар), ідентифікатор користувача та email (якщо надано дозволом).",
            "Технічні дані: IP-адреса, тип пристрою та браузера, файли cookie (зокрема для роботи функції «Запам'ятати мене» та збереження обраної мови інтерфейсу).",
            "Контент: завантажені вами відео, описи, коментарі та взаємодії на платформі."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Як ми використовуємо інформацію"
        },
        {
          "kind": "text",
          "text": "Зібрані дані використовуються виключно для:"
        },
        {
          "kind": "list",
          "items": [
            "Створення та захисту вашого облікового запису, а також відновлення пароля.",
            "Забезпечення коректної роботи функцій перегляду та завантаження відео.",
            "Підтримки користувачів та запобігання шахрайству чи порушенням правил спільноти."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Передача даних третім особам"
        },
        {
          "kind": "text",
          "text": "Ми не продаємо ваші особисті дані. Інформація може передаватися лише у випадках, необхідних для технічної роботи сервісу (наприклад, хостинг-провайдерам, сервісам відправки листів для скидання пароля) або на законну вимогу державних органів."
        },
        {
          "kind": "heading",
          "text": "4. Ваші права та видалення даних"
        },
        {
          "kind": "text",
          "text": "Ви маєте право запросити доступ до своїх персональних даних, змінити їх або вимагати повного видалення вашого облікового запису та пов'язаної з ним інформації."
        },
        {
          "kind": "heading",
          "text": "5. Контактна інформація"
        },
        {
          "kind": "text",
          "text": "Якщо у вас є запитання щодо конфіденційності або запит на видалення даних, напишіть нам: [privacy@ваш-домен.com]."
        }
      ]
    }
  },
  "ru": {
    "terms": {
      "title": "Условия использования FLASH",
      "blocks": [
        {
          "kind": "meta",
          "text": "Последнее обновление: 2 января 2027 года"
        },
        {
          "kind": "text",
          "text": "Добро пожаловать на платформу FLASH — сервис для создания, публикации и просмотра коротких видео. Регистрируясь или входя в аккаунт, вы соглашаетесь с настоящими Условиями использования."
        },
        {
          "kind": "heading",
          "text": "1. Аккаунт и регистрация"
        },
        {
          "kind": "list",
          "items": [
            "Для доступа к функциям сервиса вы можете создать аккаунт с помощью электронной почты или войти через сторонние сервисы (Google, Telegram).",
            "Вы несёте ответственность за сохранность конфиденциальности вашего пароля и за все действия, совершаемые под вашим аккаунтом.",
            "Вы обязуетесь предоставлять достоверную информацию при регистрации."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Контент пользователей и правила поведения"
        },
        {
          "kind": "list",
          "items": [
            "Вы сохраняете права на видео и другой контент, который загружаете на FLASH, но предоставляете сервису неисключительную лицензию на его показ, хранение и воспроизведение в рамках работы платформы.",
            "Запрещено публиковать: контент, нарушающий авторские права, содержащий разжигание ненависти, насилие, порнографию, мошенничество, спам или нарушающий действующее законодательство.",
            "Администрация FLASH оставляет за собой право удалять любой контент или блокировать аккаунты без предварительного уведомления в случае нарушения этих правил."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Отказ от ответственности и изменения условий"
        },
        {
          "kind": "list",
          "items": [
            "Сервис предоставляется по принципу «как есть» (as is). Мы не гарантируем бесперебойную работу платформы без технических сбоев.",
            "Мы можем обновлять настоящие Условия использования. Продолжение использования сервиса после внесения изменений означает ваше согласие с новой редакцией."
          ]
        },
        {
          "kind": "heading",
          "text": "4. Контакты"
        },
        {
          "kind": "text",
          "text": "По всем вопросам, связанным с работой сервиса, обращайтесь по адресу: [support@ваш-домен.com]."
        }
      ]
    },
    "privacy": {
      "title": "Политика конфиденциальности FLASH",
      "blocks": [
        {
          "kind": "meta",
          "text": "Последнее обновление: 2 января 2027 года"
        },
        {
          "kind": "text",
          "text": "Настоящая Политика конфиденциальности объясняет, какие данные собирает платформа FLASH, как мы их используем и защищаем."
        },
        {
          "kind": "heading",
          "text": "1. Какие данные мы собираем"
        },
        {
          "kind": "text",
          "text": "При регистрации, входе и использовании сервиса мы можем обрабатывать следующие данные:"
        },
        {
          "kind": "list",
          "items": [
            "Данные аккаунта: имя пользователя, адрес электронной почты (email), зашифрованный пароль.",
            "Данные при входе через сторонние сервисы (Google, Telegram): имя, фото профиля (аватар), идентификатор пользователя и email (если предоставлено разрешением).",
            "Технические данные: IP-адрес, тип устройства и браузера, файлы cookie (в том числе для работы функции «Запомнить меня» и сохранения выбранного языка интерфейса).",
            "Контент: загруженные вами видео, описания, комментарии и взаимодействия на платформе."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Как мы используем информацию"
        },
        {
          "kind": "text",
          "text": "Собранные данные используются исключительно для:"
        },
        {
          "kind": "list",
          "items": [
            "Создания и защиты вашего аккаунта, а также восстановления пароля.",
            "Обеспечения корректной работы функций просмотра и загрузки видео.",
            "Поддержки пользователей и предотвращения мошенничества или нарушений правил сообщества."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Передача данных третьим лицам"
        },
        {
          "kind": "text",
          "text": "Мы не продаём ваши личные данные. Информация может передаваться только в случаях, необходимых для технической работы сервиса (например, хостинг-провайдерам, сервисам отправки писем для сброса пароля) или по законному требованию государственных органов."
        },
        {
          "kind": "heading",
          "text": "4. Ваши права и удаление данных"
        },
        {
          "kind": "text",
          "text": "Вы имеете право запросить доступ к своим персональным данным, изменить их или потребовать полного удаления вашего аккаунта и связанной с ним информации."
        },
        {
          "kind": "heading",
          "text": "5. Контактная информация"
        },
        {
          "kind": "text",
          "text": "Если у вас есть вопросы о конфиденциальности или запрос на удаление данных, напишите нам: [privacy@ваш-домен.com]."
        }
      ]
    }
  },
  "en": {
    "terms": {
      "title": "FLASH Terms of Use",
      "blocks": [
        {
          "kind": "meta",
          "text": "Last updated: January 2, 2027"
        },
        {
          "kind": "text",
          "text": "Welcome to FLASH — a service for creating, publishing, and watching short videos. By registering or logging into your account, you agree to these Terms of Use."
        },
        {
          "kind": "heading",
          "text": "1. Account and Registration"
        },
        {
          "kind": "list",
          "items": [
            "To access the service features, you can create an account using your email address or sign in through third-party services (Google, Telegram).",
            "You are responsible for maintaining the confidentiality of your password and for all activities that occur under your account.",
            "You agree to provide accurate information during registration."
          ]
        },
        {
          "kind": "heading",
          "text": "2. User Content and Conduct"
        },
        {
          "kind": "list",
          "items": [
            "You retain rights to the videos and other content you upload to FLASH, but you grant the service a non-exclusive license to display, store, and reproduce it within the platform.",
            "You are prohibited from posting content that infringes copyrights, contains hate speech, violence, pornography, fraud, spam, or violates applicable law.",
            "FLASH administration reserves the right to remove any content or block accounts without prior notice in the event of a violation of these rules."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Disclaimer and Changes to Terms"
        },
        {
          "kind": "list",
          "items": [
            "The service is provided on an \"as is\" basis. We do not guarantee uninterrupted operation of the platform without technical glitches.",
            "We may update these Terms of Use. Continuing to use the service after changes are made means you agree to the new version."
          ]
        },
        {
          "kind": "heading",
          "text": "4. Contacts"
        },
        {
          "kind": "text",
          "text": "For all questions related to the operation of the service, please contact: [support@ваш-домен.com]."
        }
      ]
    },
    "privacy": {
      "title": "FLASH Privacy Policy",
      "blocks": [
        {
          "kind": "meta",
          "text": "Last updated: January 2, 2027"
        },
        {
          "kind": "text",
          "text": "This Privacy Policy explains what data the FLASH platform collects, how we use it, and how we protect it."
        },
        {
          "kind": "heading",
          "text": "1. What Data We Collect"
        },
        {
          "kind": "text",
          "text": "During registration, login, and use of the service, we may process the following data:"
        },
        {
          "kind": "list",
          "items": [
            "Account data: username, email address, encrypted password.",
            "Data when signing in via third-party services (Google, Telegram): name, profile photo (avatar), user ID, and email (if permitted).",
            "Technical data: IP address, device and browser type, cookies (in particular for the \"Remember me\" feature and saving the selected interface language).",
            "Content: videos you upload, descriptions, comments, and interactions on the platform."
          ]
        },
        {
          "kind": "heading",
          "text": "2. How We Use Information"
        },
        {
          "kind": "text",
          "text": "Collected data is used exclusively for:"
        },
        {
          "kind": "list",
          "items": [
            "Creating and protecting your account, as well as password recovery.",
            "Ensuring the proper functioning of video viewing and uploading features.",
            "User support and preventing fraud or community guideline violations."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Sharing Data with Third Parties"
        },
        {
          "kind": "text",
          "text": "We do not sell your personal data. Information may only be shared when necessary for the technical operation of the service (for example, hosting providers, email services for password resets) or upon lawful request by government authorities."
        },
        {
          "kind": "heading",
          "text": "4. Your Rights and Data Deletion"
        },
        {
          "kind": "text",
          "text": "You have the right to request access to your personal data, modify it, or request the complete deletion of your account and associated information."
        },
        {
          "kind": "heading",
          "text": "5. Contact Information"
        },
        {
          "kind": "text",
          "text": "If you have questions about privacy or a data deletion request, write to us: [privacy@ваш-домен.com]."
        }
      ]
    }
  },
  "pl": {
    "terms": {
      "title": "Regulamin FLASH",
      "blocks": [
        {
          "kind": "meta",
          "text": "Ostatnia aktualizacja: 2 stycznia 2027 r."
        },
        {
          "kind": "text",
          "text": "Witamy na platformie FLASH — serwisie do tworzenia, publikowania i oglądania krótkich filmów. Rejestrując się lub logując na konto, akceptujesz niniejszy Regulamin."
        },
        {
          "kind": "heading",
          "text": "1. Konto i rejestracja"
        },
        {
          "kind": "list",
          "items": [
            "Aby uzyskać dostęp do funkcji serwisu, możesz utworzyć konto za pomocą adresu e-mail lub zalogować się przez serwisy zewnętrzne (Google, Telegram).",
            "Ponosiesz odpowiedzialność za zachowanie poufności hasła oraz za wszystkie działania wykonywane na Twoim koncie.",
            "Zobowiązujesz się do podawania prawdziwych informacji podczas rejestracji."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Treści użytkowników i zasady zachowania"
        },
        {
          "kind": "list",
          "items": [
            "Zachowujesz prawa do filmów i innych treści przesyłanych do FLASH, ale udzielasz serwisowi niewyłącznej licencji na ich wyświetlanie, przechowywanie i odtwarzanie w ramach działania platformy.",
            "Zabrania się publikowania: treści naruszających prawa autorskie, zawierających mowę nienawiści, przemoc, pornografię, oszustwa, spam lub naruszających obowiązujące prawo.",
            "Administracja FLASH zastrzega sobie prawo do usuwania wszelkich treści lub blokowania kont bez uprzedniego powiadomienia w przypadku naruszenia niniejszych zasad."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Wyłączenie odpowiedzialności i zmiany regulaminu"
        },
        {
          "kind": "list",
          "items": [
            "Serwis jest udostępniany na zasadzie „tak jak jest” (as is). Nie gwarantujemy nieprzerwanego działania platformy bez usterek technicznych.",
            "Możemy aktualizować niniejszy Regulamin. Dalsze korzystanie z serwisu po wprowadzeniu zmian oznacza akceptację nowej wersji."
          ]
        },
        {
          "kind": "heading",
          "text": "4. Kontakt"
        },
        {
          "kind": "text",
          "text": "We wszystkich sprawach związanych z działaniem serwisu prosimy o kontakt pod adresem: [support@ваш-домен.com]."
        }
      ]
    },
    "privacy": {
      "title": "Polityka prywatności FLASH",
      "blocks": [
        {
          "kind": "meta",
          "text": "Ostatnia aktualizacja: 2 stycznia 2027 r."
        },
        {
          "kind": "text",
          "text": "Niniejsza Polityka prywatności wyjaśnia, jakie dane gromadzi platforma FLASH, jak je wykorzystujemy i chronimy."
        },
        {
          "kind": "heading",
          "text": "1. Jakie dane gromadzimy"
        },
        {
          "kind": "text",
          "text": "Podczas rejestracji, logowania i korzystania z serwisu możemy przetwarzać następujące dane:"
        },
        {
          "kind": "list",
          "items": [
            "Dane konta: nazwa użytkownika, adres e-mail, zaszyfrowane hasło.",
            "Dane przy logowaniu przez serwisy zewnętrzne (Google, Telegram): imię, zdjęcie profilowe (awatar), identyfikator użytkownika oraz e-mail (jeśli udzielono zgody).",
            "Dane techniczne: adres IP, typ urządzenia i przeglądarki, pliki cookie (w szczególności do działania funkcji „Zapamiętaj mnie” oraz zapisywania wybranego języka interfejsu).",
            "Treści: przesłane filmy, opisy, komentarze i interakcje na platformie."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Jak wykorzystujemy informacje"
        },
        {
          "kind": "text",
          "text": "Zebrane dane są wykorzystywane wyłącznie do:"
        },
        {
          "kind": "list",
          "items": [
            "Tworzenia i ochrony konta oraz odzyskiwania hasła.",
            "Zapewnienia prawidłowego działania funkcji oglądania i przesyłania filmów.",
            "Wsparcia użytkowników oraz zapobiegania oszustwom i naruszeniom zasad społeczności."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Udostępnianie danych podmiotom trzecim"
        },
        {
          "kind": "text",
          "text": "Nie sprzedajemy Twoich danych osobowych. Informacje mogą być przekazywane wyłącznie w przypadkach niezbędnych do technicznego działania serwisu (np. dostawcom hostingu, serwisom wysyłki e-maili do resetowania hasła) lub na prawne żądanie organów państwowych."
        },
        {
          "kind": "heading",
          "text": "4. Twoje prawa i usuwanie danych"
        },
        {
          "kind": "text",
          "text": "Masz prawo zażądać dostępu do swoich danych osobowych, ich zmiany lub całkowitego usunięcia konta i powiązanych z nim informacji."
        },
        {
          "kind": "heading",
          "text": "5. Informacje kontaktowe"
        },
        {
          "kind": "text",
          "text": "Jeśli masz pytania dotyczące prywatności lub chcesz zgłosić żądanie usunięcia danych, napisz do nas: [privacy@ваш-домен.com]."
        }
      ]
    }
  },
  "kk": {
    "terms": {
      "title": "FLASH пайдалану шарттары",
      "blocks": [
        {
          "kind": "meta",
          "text": "Соңғы жаңарту: 2027 жылғы 2 қаңтар"
        },
        {
          "kind": "text",
          "text": "FLASH платформасына қош келдіңіз — қысқа видеоларды жасауға, жариялауға және көруге арналған сервис. Тіркелу немесе есептік жазбаға кіру арқылы сіз осы Пайдалану шарттарымен келісесіз."
        },
        {
          "kind": "heading",
          "text": "1. Есептік жазба және тіркелу"
        },
        {
          "kind": "list",
          "items": [
            "Сервис функцияларына қол жеткізу үшін электрондық пошта арқылы есептік жазба жасай аласыз немесе сыртқы сервистер (Google, Telegram) арқылы кіре аласыз.",
            "Құпия сөзіңіздің құпиялылығын сақтауға және есептік жазбаңыз арқылы жасалған барлық әрекеттерге өзіңіз жауап бересіз.",
            "Тіркелу кезінде шынайы ақпарат беруге міндеттенесіз."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Пайдаланушы контенті және тәртіп ережелері"
        },
        {
          "kind": "list",
          "items": [
            "FLASH-қа жүктеген видеолар мен басқа контентке құқықтарыңызды сақтайсыз, бірақ сервиске оны платформа аясында көрсетуге, сақтауға және ойнатуға айрықша емес лицензия бересіз.",
            "Жариялауға тыйым салынады: авторлық құқықтарды бұзатын, өшпенділік тілін, зорлық-зомбылықты, порнографияны, алаяқтықты, спамды қамтитын немесе қолданыстағы заңнаманы бұзатын контент.",
            "FLASH әкімшілігі осы ережелер бұзылған жағдайда алдын ала ескертусіз кез келген контентті жоюға немесе есептік жазбаларды бұғаттауға құқылы."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Жауапкершіліктен бас тарту және шарттарды өзгерту"
        },
        {
          "kind": "list",
          "items": [
            "Сервис «бар қалпында» (as is) қағидаты бойынша ұсынылады. Біз платформаның техникалық ақауларсыз үздіксіз жұмыс істеуіне кепілдік бермейміз.",
            "Біз осы Пайдалану шарттарын жаңартуымыз мүмкін. Өзгерістер енгізілгеннен кейін сервисті пайдалануды жалғастыру жаңа редакциямен келісетініңізді білдіреді."
          ]
        },
        {
          "kind": "heading",
          "text": "4. Байланыс"
        },
        {
          "kind": "text",
          "text": "Сервис жұмысына қатысты барлық сұрақтар бойынша мына мекенжайға хабарласыңыз: [support@ваш-домен.com]."
        }
      ]
    },
    "privacy": {
      "title": "FLASH құпиялылық саясаты",
      "blocks": [
        {
          "kind": "meta",
          "text": "Соңғы жаңарту: 2027 жылғы 2 қаңтар"
        },
        {
          "kind": "text",
          "text": "Осы Құпиялылық саясаты FLASH платформасы қандай деректерді жинайтынын, оларды қалай пайдаланатынымызды және қорғайтынымызды түсіндіреді."
        },
        {
          "kind": "heading",
          "text": "1. Біз қандай деректерді жинаймыз"
        },
        {
          "kind": "text",
          "text": "Тіркелу, кіру және сервисті пайдалану кезінде біз мынадай деректерді өңдей аламыз:"
        },
        {
          "kind": "list",
          "items": [
            "Есептік жазба деректері: пайдаланушы аты, электрондық пошта мекенжайы (email), шифрланған құпия сөз.",
            "Сыртқы сервистер (Google, Telegram) арқылы кіру кезіндегі деректер: аты, профиль фотосы (аватар), пайдаланушы идентификаторы және email (рұқсат берілсе).",
            "Техникалық деректер: IP-мекенжай, құрылғы мен браузер түрі, cookie файлдары (соның ішінде «Мені есте сақтау» функциясының жұмысы және таңдалған интерфейс тілін сақтау үшін).",
            "Контент: сіз жүктеген видеолар, сипаттамалар, пікірлер және платформадағы өзара әрекеттесулер."
          ]
        },
        {
          "kind": "heading",
          "text": "2. Ақпаратты қалай пайдаланамыз"
        },
        {
          "kind": "text",
          "text": "Жиналған деректер тек мына мақсаттарда пайдаланылады:"
        },
        {
          "kind": "list",
          "items": [
            "Есептік жазбаңызды жасау және қорғау, сондай-ақ құпия сөзді қалпына келтіру.",
            "Видео көру және жүктеу функцияларының дұрыс жұмыс істеуін қамтамасыз ету.",
            "Пайдаланушыларды қолдау және алаяқтық пен қауымдастық ережелерін бұзудың алдын алу."
          ]
        },
        {
          "kind": "heading",
          "text": "3. Деректерді үшінші тұлғаларға беру"
        },
        {
          "kind": "text",
          "text": "Біз сіздің жеке деректеріңізді сатпаймыз. Ақпарат тек сервистің техникалық жұмысына қажет болған жағдайда (мысалы, хостинг-провайдерлерге, құпия сөзді қалпына келтіру хаттарын жіберу сервистеріне) немесе мемлекеттік органдардың заңды талабы бойынша берілуі мүмкін."
        },
        {
          "kind": "heading",
          "text": "4. Сіздің құқықтарыңыз және деректерді жою"
        },
        {
          "kind": "text",
          "text": "Сіз өзіңіздің жеке деректеріңізге қол жеткізуді, оларды өзгертуді немесе есептік жазбаңыз бен оған байланысты ақпаратты толық жоюды талап етуге құқылысыз."
        },
        {
          "kind": "heading",
          "text": "5. Байланыс ақпараты"
        },
        {
          "kind": "text",
          "text": "Құпиялылыққа қатысты сұрақтарыңыз немесе деректерді жою туралы сұрауыңыз болса, бізге жазыңыз: [privacy@ваш-домен.com]."
        }
      ]
    }
  }
};
