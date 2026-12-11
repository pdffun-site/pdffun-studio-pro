(function () {
  "use strict";

  const translations = {
    en: {
      accountTitle: "Account", continueGoogle: "Continue with Google", superAdmin: "Super Admin", signOut: "Sign out", accountSetup: "Google sign-in is awaiting private preview configuration.", accountRetry: "Google sign-in failed. Try again.", accountWelcome: "Sign in or create an account with Google.", accountUnavailable: "Account information is unavailable.",
      usageTitle: "Usage analytics", usageChoice: "Share completed tool counts", usageDetails: "Share the tool name and a daily count. Guest counts are grouped without guest IDs. Signed-in counts are linked to your account. Documents and filenames stay on your device.",
      workspace: "My workspace", workspacePrivacy: "Favorites and tool history stay in this browser. Documents and filenames are never saved here.",
      browse: "Browse tools", favorites: "Favorites", recent: "Recently used", clearHistory: "Clear history", remove: "Remove",
      emptyFavorites: "Save a tool here for quick access.", emptyRecent: "Completed tools will appear here.",
      all: "All tools", organize: "Organize", "convert-from": "Convert from PDF", "convert-to": "Convert to PDF",
      optimize: "Compress & OCR", security: "Security", ai: "Analyze", generators: "Create",
      titleStart: "Your PDF workspace.", titleEnd: "On your device.", heroDescription: "Organize, convert and inspect documents in a browser-based studio.",
      search: "Search PDF tools", searchPlaceholder: "Search tools, e.g. merge PDF", toolLibrary: "Tool library", privacy: "Privacy",
      free: "Free to use", local: "Local file processing", watermark: "No forced watermark",
      open: "Open tool", noResults: "No matching tools.", favorite: "Save to favorites", favorited: "Saved to favorites",
      light: "Light mode", dark: "Dark mode", language: "Language", selectFiles: "Select files",
      run: "Run tool", sample: "Try sample", download: "Download", close: "Close", drop: "Or drop files here",
      preview: "Preview", emptyPreview: "Select a file or try a sample to see a preview."
    },
    ar: {
      "accountTitle": "الحساب",
      "continueGoogle": "المتابعة باستخدام Google",
      "superAdmin": "المشرف العام",
      "signOut": "تسجيل الخروج",
      "accountSetup": "تسجيل الدخول باستخدام Google بانتظار إعداد المعاينة الخاصة.",
      "accountRetry": "تعذّر تسجيل الدخول باستخدام Google. حاول مرة أخرى.",
      "accountWelcome": "سجّل الدخول أو أنشئ حسابًا باستخدام Google.",
      "accountUnavailable": "معلومات الحساب غير متاحة.",
      "usageTitle": "إحصاءات الاستخدام",
      "usageChoice": "مشاركة عدد مرات تشغيل الأدوات المكتملة",
      "usageDetails": "شارك اسم الأداة وعدد مرات استخدامها يوميًا. تُجمّع إحصاءات الزوار دون معرّفات. بعد تسجيل الدخول، ترتبط الإحصاءات بحسابك. تبقى المستندات وأسماء الملفات على جهازك.",
      "workspace": "مساحة عملي",
      "workspacePrivacy": "تبقى المفضلات وسجل الأدوات في هذا المتصفح. لا تُحفظ هنا المستندات أو أسماء الملفات.",
      "browse": "تصفّح الأدوات",
      "favorites": "المفضلات",
      "recent": "المستخدمة مؤخرًا",
      "clearHistory": "مسح السجل",
      "remove": "إزالة",
      "emptyFavorites": "احفظ أداة للوصول إليها بسرعة.",
      "emptyRecent": "تظهر هنا الأدوات التي تستخدمها بنجاح.",
      "all": "جميع الأدوات",
      "organize": "تنظيم",
      "convert-from": "التحويل من PDF",
      "convert-to": "التحويل إلى PDF",
      "optimize": "الضغط والتعرّف على النصوص",
      "security": "الأمان",
      "ai": "التحليل",
      "generators": "الإنشاء",
      "titleStart": "مساحة عمل PDF الخاصة بك.",
      "titleEnd": "على جهازك.",
      "heroDescription": "نظّم المستندات وحوّلها وافحصها في متصفحك.",
      "search": "البحث عن أدوات PDF",
      "searchPlaceholder": "ابحث عن أداة، مثل دمج PDF",
      "toolLibrary": "مكتبة الأدوات",
      "privacy": "الخصوصية",
      "free": "مجاني",
      "local": "معالجة الملفات على جهازك",
      "watermark": "بلا علامة مائية مفروضة",
      "open": "فتح الأداة",
      "noResults": "لا توجد أدوات مطابقة.",
      "favorite": "إضافة إلى المفضلات",
      "favorited": "تمت الإضافة إلى المفضلات",
      "light": "الوضع الفاتح",
      "dark": "الوضع الداكن",
      "language": "اللغة",
      "selectFiles": "اختيار الملفات",
      "run": "تشغيل الأداة",
      "sample": "تجربة مثال",
      "download": "تنزيل",
      "close": "إغلاق",
      "drop": "أو أسقط الملفات هنا",
      "preview": "معاينة",
      "emptyPreview": "اختر ملفًا أو جرّب مثالًا لعرض المعاينة.",
    },
    ur: {
      "accountTitle": "اکاؤنٹ",
      "continueGoogle": "Google کے ساتھ جاری رکھیں",
      "superAdmin": "اعلیٰ منتظم",
      "signOut": "سائن آؤٹ کریں",
      "accountSetup": "Google سائن اِن کے لیے نجی پیش منظر کی ترتیب باقی ہے۔",
      "accountRetry": "Google کے ساتھ سائن اِن نہیں ہو سکا۔ دوبارہ کوشش کریں۔",
      "accountWelcome": "Google کے ساتھ سائن اِن کریں یا اکاؤنٹ بنائیں۔",
      "accountUnavailable": "اکاؤنٹ کی معلومات دستیاب نہیں ہیں۔",
      "usageTitle": "استعمال کے اعداد و شمار",
      "usageChoice": "ٹول کے مکمل استعمال کی تعداد شیئر کریں",
      "usageDetails": "ٹول کا نام اور روزانہ کی تعداد شیئر کریں۔ مہمانوں کے اعداد بغیر شناختی کوڈ کے جمع ہوتے ہیں۔ سائن اِن ہونے پر یہ تعداد آپ کے اکاؤنٹ سے منسلک ہوتی ہے۔ دستاویزات اور فائلوں کے نام آپ کے آلے پر رہتے ہیں۔",
      "workspace": "میری ورک اسپیس",
      "workspacePrivacy": "پسندیدہ ٹولز اور استعمال کی ہسٹری اسی براؤزر میں رہتی ہے۔ دستاویزات اور فائلوں کے نام یہاں محفوظ نہیں ہوتے۔",
      "browse": "ٹولز دیکھیں",
      "favorites": "پسندیدہ",
      "recent": "حال ہی میں استعمال شدہ",
      "clearHistory": "ہسٹری صاف کریں",
      "remove": "ہٹائیں",
      "emptyFavorites": "فوری رسائی کے لیے کوئی ٹول محفوظ کریں۔",
      "emptyRecent": "کامیابی سے استعمال کیے گئے ٹولز یہاں دکھائی دیں گے۔",
      "all": "تمام ٹولز",
      "organize": "ترتیب دیں",
      "convert-from": "PDF سے تبدیل کریں",
      "convert-to": "PDF میں تبدیل کریں",
      "optimize": "کمپریشن اور متن کی شناخت",
      "security": "سکیورٹی",
      "ai": "تجزیہ",
      "generators": "بنائیں",
      "titleStart": "آپ کی PDF ورک اسپیس۔",
      "titleEnd": "آپ کے اپنے آلے پر۔",
      "heroDescription": "اپنے براؤزر میں دستاویزات ترتیب دیں، تبدیل کریں اور جانچیں۔",
      "search": "PDF ٹولز تلاش کریں",
      "searchPlaceholder": "ٹول تلاش کریں، مثلاً PDF ضم کریں",
      "toolLibrary": "ٹول لائبریری",
      "privacy": "رازداری",
      "free": "مفت استعمال",
      "local": "فائلوں پر اپنے آلے میں کارروائی",
      "watermark": "کوئی لازمی واٹرمارک نہیں",
      "open": "ٹول کھولیں",
      "noResults": "کوئی متعلقہ ٹول نہیں ملا۔",
      "favorite": "پسندیدہ میں شامل کریں",
      "favorited": "پسندیدہ میں شامل ہے",
      "light": "روشن موڈ",
      "dark": "گہرا موڈ",
      "language": "زبان",
      "selectFiles": "فائلیں منتخب کریں",
      "run": "ٹول چلائیں",
      "sample": "نمونہ آزمائیں",
      "download": "ڈاؤن لوڈ کریں",
      "close": "بند کریں",
      "drop": "یا فائلیں یہاں چھوڑیں",
      "preview": "پیش منظر",
      "emptyPreview": "پیش منظر کے لیے فائل منتخب کریں یا نمونہ آزمائیں۔",
    },
    es: {
      accountTitle: "Cuenta", continueGoogle: "Continuar con Google", superAdmin: "Superadministración", signOut: "Cerrar sesión", accountSetup: "El acceso con Google está pendiente de configuración en la vista privada.", accountRetry: "No se pudo iniciar sesión con Google. Vuelve a intentarlo.", accountWelcome: "Inicia sesión o crea una cuenta con Google.", accountUnavailable: "La información de la cuenta no está disponible.",
      usageTitle: "Estadísticas de uso", usageChoice: "Compartir el número de usos completados", usageDetails: "Comparte el nombre de la herramienta y un recuento diario. Los recuentos de invitados se agrupan sin identificadores. Al iniciar sesión, los recuentos se vinculan a tu cuenta. Los documentos y sus nombres se quedan en tu dispositivo.",
      workspace: "Mi espacio", workspacePrivacy: "Los favoritos y el historial permanecen en este navegador. Aquí no se guardan documentos ni nombres de archivo.",
      browse: "Explorar herramientas", favorites: "Favoritos", recent: "Uso reciente", clearHistory: "Borrar historial", remove: "Quitar",
      emptyFavorites: "Guarda una herramienta para acceder a ella rápidamente.", emptyRecent: "Aquí aparecerán las herramientas que uses.",
      all: "Todas", organize: "Organizar", "convert-from": "Convertir desde PDF", "convert-to": "Convertir a PDF",
      optimize: "Comprimir y OCR", security: "Seguridad", ai: "Analizar", generators: "Crear",
      titleStart: "Tu espacio PDF.", titleEnd: "En tu dispositivo.", heroDescription: "Organiza, convierte e inspecciona documentos en tu navegador.",
      search: "Buscar herramientas PDF", searchPlaceholder: "Busca herramientas, p. ej. unir PDF", toolLibrary: "Herramientas", privacy: "Privacidad",
      free: "Uso gratuito", local: "Procesamiento local", watermark: "Sin marcas obligatorias",
      open: "Abrir herramienta", noResults: "No hay herramientas que coincidan.", favorite: "Guardar en favoritos", favorited: "Guardado en favoritos",
      light: "Modo claro", dark: "Modo oscuro", language: "Idioma", selectFiles: "Seleccionar archivos",
      run: "Ejecutar", sample: "Probar ejemplo", download: "Descargar", close: "Cerrar", drop: "O arrastra archivos aquí",
      preview: "Vista previa", emptyPreview: "Selecciona un archivo o prueba un ejemplo para ver la vista previa."
    },
    fr: {
      accountTitle: "Compte", continueGoogle: "Continuer avec Google", superAdmin: "Super-administration", signOut: "Se déconnecter", accountSetup: "La connexion Google attend la configuration de l’aperçu privé.", accountRetry: "La connexion avec Google a échoué. Réessayez.", accountWelcome: "Connectez-vous ou créez un compte avec Google.", accountUnavailable: "Les informations du compte sont indisponibles.",
      usageTitle: "Statistiques d’utilisation", usageChoice: "Partager le nombre d’utilisations terminées", usageDetails: "Partagez le nom de l’outil et un décompte quotidien. Les décomptes des visiteurs sont regroupés sans identifiant. Une fois connecté, les décomptes sont associés à votre compte. Les documents et leurs noms restent sur votre appareil.",
      workspace: "Mon espace", workspacePrivacy: "Les favoris et l’historique restent dans ce navigateur. Aucun document ou nom de fichier n’est enregistré ici.",
      browse: "Parcourir les outils", favorites: "Favoris", recent: "Utilisés récemment", clearHistory: "Effacer l’historique", remove: "Retirer",
      emptyFavorites: "Ajoutez un outil pour y accéder rapidement.", emptyRecent: "Les outils que vous utilisez apparaîtront ici.",
      all: "Tous les outils", organize: "Organiser", "convert-from": "Convertir depuis PDF", "convert-to": "Convertir en PDF",
      optimize: "Compression et OCR", security: "Sécurité", ai: "Analyser", generators: "Créer",
      titleStart: "Votre espace PDF.", titleEnd: "Sur votre appareil.", heroDescription: "Organisez, convertissez et inspectez vos documents dans votre navigateur.",
      search: "Rechercher des outils PDF", searchPlaceholder: "Rechercher, p. ex. fusionner des PDF", toolLibrary: "Catalogue d’outils", privacy: "Confidentialité",
      free: "Gratuit", local: "Traitement local", watermark: "Aucun filigrane imposé",
      open: "Ouvrir l’outil", noResults: "Aucun outil correspondant.", favorite: "Ajouter aux favoris", favorited: "Ajouté aux favoris",
      light: "Mode clair", dark: "Mode sombre", language: "Langue", selectFiles: "Sélectionner des fichiers",
      run: "Exécuter", sample: "Tester un exemple", download: "Télécharger", close: "Fermer", drop: "Ou déposez vos fichiers ici",
      preview: "Aperçu", emptyPreview: "Sélectionnez un fichier ou essayez un exemple pour afficher un aperçu."
    },
  };

  const toolNames = {
    "merge-pdf": ["Unir PDF", "Fusionner des PDF"], "split-pdf": ["Dividir PDF", "Diviser un PDF"],
    "organize-pdf": ["Organizar PDF", "Organiser un PDF"], "rotate-pdf": ["Girar PDF", "Faire pivoter un PDF"],
    "crop-pdf": ["Recortar PDF", "Rogner un PDF"], "page-numbers": ["Numerar páginas", "Numéroter les pages"],
    "add-watermark": ["Añadir marca de agua", "Ajouter un filigrane"], "edit-pdf": ["Añadir texto a PDF", "Ajouter du texte"],
    "visual-page-deleter": ["Eliminar páginas", "Supprimer des pages"], "resize-pdf": ["Cambiar tamaño de página", "Redimensionner les pages"],
    "pdf-to-text": ["PDF a texto", "PDF en texte"], "pdf-to-powerpoint": ["Texto PDF a PowerPoint", "Texte PDF en PowerPoint"],
    "pdf-to-markdown": ["PDF a Markdown", "PDF en Markdown"], "pdf-to-jpg": ["PDF a JPG", "PDF en JPG"],
    "pdf-to-png": ["Página PDF a PNG", "Page PDF en PNG"], "jpg-to-pdf": ["JPG a PDF", "JPG en PDF"],
    "compress-target": ["Comprimir PDF a un tamaño", "Compresser un PDF à une taille cible"],
    "compress-pdf": ["Reescribir PDF sin pérdida", "Réécrire un PDF sans perte"],
    "ocr-pdf": ["OCR PDF a texto", "OCR PDF en texte"], "barcode-generator": ["Generar códigos de barras y QR", "Créer des codes-barres et QR"],
    "invoice-generator": ["Crear facturas y recibos", "Créer des factures et reçus"],
    "ai-summarizer": ["Resumen extractivo de PDF", "Résumé extractif d’un PDF"], "bates-numbering": ["Numeración Bates", "Numérotation Bates"],
    "add-header-footer": ["Añadir encabezado", "Ajouter un en-tête"], "flatten-pdf": ["Aplanar formularios PDF", "Aplatir les formulaires PDF"],
    "metadata-scrubber": ["Eliminar metadatos comunes", "Supprimer les métadonnées courantes"],
    "reverse-pdf": ["Invertir el orden de páginas", "Inverser l’ordre des pages"], "interleave-pdfs": ["Intercalar PDF", "Entrelacer des PDF"],
    "split-pages-zip": ["Páginas PDF a ZIP", "Pages PDF en ZIP"], "insert-blank-pages": ["Insertar páginas en blanco", "Insérer des pages vierges"],
    "duplicate-pages": ["Duplicar páginas PDF", "Dupliquer les pages PDF"], "two-up-pdf": ["Dos páginas por hoja", "Deux pages par feuille"],
    "blank-pdf": ["Crear PDF en blanco", "Créer un PDF vierge"], "text-to-pdf": ["Texto a PDF", "Texte en PDF"],
    "combine-text-files": ["Combinar archivos de texto", "Combiner des fichiers texte"], "normalize-text": ["Limpiar espacios de texto", "Nettoyer les espaces du texte"],
    "pdf-to-json": ["Texto PDF a JSON", "Texte PDF en JSON"], "pdf-to-html": ["Texto PDF a HTML", "Texte PDF en HTML"],
    "pdf-to-webp": ["Página PDF a WebP", "Page PDF en WebP"], "pdf-grayscale": ["PDF en escala de grises", "PDF en niveaux de gris"],
    "pdf-invert-colors": ["Invertir colores de PDF", "Inverser les couleurs PDF"], "rasterize-pdf": ["Rasterizar PDF", "Pixelliser les pages PDF"],
    "pdf-page-report": ["Informe de tamaños de página", "Rapport de dimensions des pages"], "pdf-metadata-report": ["Informe de metadatos PDF", "Rapport de métadonnées PDF"],
    "pdf-link-report": ["Informe de enlaces PDF", "Rapport de liens PDF"], "pdf-form-report": ["Informe de formularios PDF", "Rapport de formulaires PDF"],
    "pdf-safety-report": ["Inspección de seguridad PDF", "Inspection de sécurité PDF"], "file-checksum": ["Suma SHA-256", "Empreinte SHA-256"],
    "compare-pdf-text": ["Comparar texto de PDF", "Comparer le texte de PDF"], "pdf-text-statistics": ["Estadísticas de texto PDF", "Statistiques de texte PDF"],
    "edit-pdf-metadata": ["Editar metadatos PDF", "Modifier les métadonnées PDF"],
    "pdf-page-labels": ["Definir etiquetas de páginas", "Définir les libellés de pages"],
    "attach-pdf-files": ["Adjuntar archivos a PDF", "Joindre des fichiers au PDF"],
    "extract-pdf-attachments": ["Extraer adjuntos de PDF", "Extraire les pièces jointes PDF"],
    "fill-pdf-form": ["Rellenar formulario PDF con JSON", "Remplir un formulaire PDF avec JSON"],
    "export-pdf-form-values": ["Exportar valores de formulario PDF", "Exporter les valeurs de formulaire PDF"],
    "remove-pdf-links": ["Eliminar enlaces interactivos PDF", "Supprimer les liens interactifs PDF"],
    "pdf-booklet": ["Crear cuadernillo PDF", "Créer un livret PDF"],
    "pdf-poster": ["Dividir PDF en mosaico", "Mosaïque d’affiche PDF"],
    "remove-blank-pdf-pages": ["Eliminar páginas en blanco", "Supprimer les pages blanches"],
    "export-pdf-bookmarks": ["Exportar marcadores de PDF", "Exporter les signets PDF"],
    "pdf-contact-sheet": ["Crear hoja de miniaturas PDF", "Créer une planche de vignettes PDF"],
    "expand-pdf-margins": ["Ampliar márgenes de PDF", "Agrandir les marges PDF"],
    "pad-pdf-page-count": ["Completar el número de páginas", "Compléter le nombre de pages"],
    "group-pdf-orientation": ["Agrupar páginas por orientación", "Grouper les pages par orientation"],
    "split-pdf-batches": ["Dividir PDF en lotes", "Diviser un PDF en lots"],
    "split-pdf-bookmarks": ["Dividir PDF por marcadores", "Diviser un PDF par signets"],
    "reset-pdf-form": ["Borrar campos de formulario PDF", "Vider les champs de formulaire PDF"],
    "overlay-pdf-letterhead": ["Aplicar membrete a PDF", "Appliquer un papier à en-tête PDF"],
    "lined-paper-pdf": ["Papel pautado imprimible", "Papier ligné imprimable"],
    "graph-paper-pdf": ["Papel cuadriculado imprimible", "Papier quadrillé imprimable"],
    "csv-to-pdf": ["Convertir tabla CSV a PDF", "Convertir un tableau CSV en PDF"],
    "image-to-webp": ["Convertir JPG o PNG a WebP", "Convertir JPG ou PNG en WebP"],
    "photo-grid-pdf": ["Crear hoja de contactos fotográfica", "Créer une planche-contact photo"],
    "compare-pdf-visually": ["Comparar páginas visualmente", "Comparer les pages visuellement"],
    "stack-pdf-pages-image": ["Combinar páginas en una imagen PNG", "Assembler les pages en une image PNG"],
    "split-pdf-spreads": ["Separar páginas dobles de PDF", "Scinder les doubles pages PDF"],
    "find-pdf-text": ["Buscar texto y exportar coincidencias", "Rechercher du texte et exporter les résultats"],
    "image-only-pdf-pages": ["Detectar páginas que necesitan OCR", "Repérer les pages à passer à l’OCR"],
    "assemble-duplex-pdf": ["Ordenar escaneos PDF a doble cara", "Assembler des scans PDF recto verso"],
    "split-pdf-blank-separators": ["Dividir PDF por separadores en blanco", "Diviser un PDF aux pages blanches"],
    "stamp-pdf-image": ["Estampar una imagen en PDF", "Apposer une image sur chaque page PDF"],
    "add-pdf-bookmarks": ["Definir marcadores de PDF", "Définir les signets PDF"],
    "make-pdf-form": ["Crear un formulario PDF rellenable", "Créer un formulaire PDF remplissable"],
    "calendar-pdf": ["Calendario mensual imprimible", "Calendrier mensuel imprimable"],
    "address-labels-pdf": ["Hoja imprimible de etiquetas de dirección", "Planche d’étiquettes d’adresse imprimable"],
    "highlight-pdf-text": ["Resaltar coincidencias en PDF", "Surligner le texte correspondant dans un PDF"],
    "pdf-to-docx-text": ["Texto PDF a Word", "Texte PDF vers Word"],
    "docx-to-pdf-text": ["Texto de Word a PDF", "Texte Word vers PDF"],
    "pdf-to-epub": ["Texto PDF a EPUB", "Texte PDF vers EPUB"],
    "export-pdf-comments": ["Exportar comentarios PDF", "Exporter les commentaires PDF"],
    "add-pdf-note": ["Añadir nota adhesiva a PDF", "Ajouter un pense-bête au PDF"],
    "add-pdf-contents": ["Insertar índice interactivo en PDF", "Insérer un sommaire cliquable"],
    "set-pdf-language": ["Definir idioma del documento PDF", "Définir la langue du document PDF"],
    "pdf-accessibility-signals": ["Inspeccionar señales de accesibilidad", "Inspecter les indices d’accessibilité"],
    "mirror-pdf-pages": ["Reflejar páginas PDF horizontalmente", "Retourner les pages PDF horizontalement"],
    "extract-pdf-images": ["Extraer imágenes incrustadas de PDF", "Extraire les images intégrées du PDF"],
    "searchable-pdf-ocr": ["Crear PDF escaneado con texto buscable", "Créer un PDF numérisé interrogeable"],
    "remove-pdf-review-markup": ["Quitar anotaciones de revisión PDF", "Retirer les annotations de révision"],
    "pdf-print-trim-marks": ["Añadir marcas de corte PDF", "Ajouter des traits de coupe PDF"],
    "redact-pdf-rectangle": ["Censurar una zona rectangular PDF", "Caviarder un rectangle dans un PDF"],
  };

  const rtlToolNames = {
    "merge-pdf": [
      "دمج ملفات PDF",
      "PDF فائلیں ضم کریں"
    ],
    "split-pdf": [
      "تقسيم PDF",
      "PDF تقسیم کریں"
    ],
    "rotate-pdf": [
      "تدوير PDF",
      "PDF گھمائیں"
    ],
    "compress-pdf": [
      "إعادة حفظ PDF دون فقدان",
      "PDF بغیر معیار گھٹائے دوبارہ محفوظ کریں"
    ],
    "pdf-to-text": [
      "تحويل PDF إلى نص",
      "PDF سے متن نکالیں"
    ],
    "jpg-to-pdf": [
      "تحويل JPG إلى PDF",
      "JPG کو PDF میں تبدیل کریں"
    ],
    "blank-pdf": [
      "إنشاء PDF فارغ",
      "خالی PDF بنائیں"
    ],
    "ocr-pdf": [
      "استخراج النص من PDF بالتعرّف الضوئي",
      "OCR سے PDF کا متن نکالیں"
    ]
  };
  const rtlLanguages = new Set(["ar", "ur"]);
  const key = "pdffun-locale";
  let language = "en";
  try {
    const stored = localStorage.getItem(key);
    if (Object.hasOwn(translations, stored)) language = stored;
  } catch {}

  function get(value) { return translations[language][value] ?? translations.en[value]; }

  function render() {
    document.documentElement.lang = language;
    document.documentElement.dir = rtlLanguages.has(language) ? "rtl" : "ltr";
    for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = get(node.dataset.i18n);
    for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.placeholder = get(node.dataset.i18nPlaceholder);
    for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", get(node.dataset.i18nLabel));
  }

  window.PDFFunLocale = {
    get,
    render,
    current: () => language,
    toolName: tool => rtlToolNames[tool.id]?.[{ ar: 0, ur: 1 }[language]] ||
      toolNames[tool.id]?.[{ es: 0, fr: 1 }[language]] || tool.name,
    change(locale) {
      if (!Object.hasOwn(translations, locale)) return;
      language = locale;
      try { localStorage.setItem(key, locale); } catch {}
      render();
      window.dispatchEvent(new Event("pdffun:locale"));
    },
  };
  document.addEventListener("DOMContentLoaded", render);
})();
