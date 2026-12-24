import type { Dictionary } from './translate';

/** Names and technical terms that read the same in Hindi */
const UNCHANGED = [
  'DPI', 'JPG', 'PNG', 'PDF', 'HEIC...', 'HEIC → JPG', '100 KB', '200 KB', '300 KB', '500 KB',
  '1 MB', '{} DPI', '{}×{} px • {} • {}', '{} • {}×{} px', 'e.g., Aarav Kumar Sharma',
];

export const hi: Dictionary = {
  ...Object.fromEntries(
    UNCHANGED.map((text) => {
      let n = 0;
      return [text, text.replace(/\{\}/g, () => `{${++n}}`)];
    }),
  ),

  // Header, tabs and footer
  'Exact photo, signature & PDF sizes for government, exam & visa portals':
    'सरकारी, परीक्षा और वीज़ा पोर्टल के लिए सही साइज़ की फोटो, हस्ताक्षर और PDF',
  '100% Local — Your files never leave your device':
    '100% लोकल — आपकी फाइलें आपके डिवाइस से बाहर नहीं जातीं',
  'Offline Mode — Photo and PDF tools still work': 'ऑफलाइन मोड — फोटो और PDF टूल अब भी काम करेंगे',
  'Install App': 'ऐप इंस्टॉल करें',
  'Install PortalReady on iOS': 'iOS पर PortalReady इंस्टॉल करें',
  'Install on iPhone / iPad': 'iPhone / iPad पर इंस्टॉल करें',
  'Close install instructions': 'इंस्टॉल के निर्देश बंद करें',
  'Tap **Share**. If you cannot see it, first open the menu button next to the web address.':
    '**Share** दबाएँ। अगर यह न दिखे, तो पहले वेब पते के पास वाला मेनू बटन दबाएँ।',
  'Tap **Add to Home Screen**. If it is not in the list, tap **View More** or scroll down.':
    '**Add to Home Screen** दबाएँ। अगर यह सूची में न हो, तो **View More** दबाएँ या नीचे स्क्रॉल करें।',
  'Tool modes': 'टूल',
  'PortalReady modes': 'PortalReady के टूल',
  'Photo & Signature': 'फोटो और हस्ताक्षर',
  Photo: 'फोटो',
  'Batch Resize': 'कई फोटो एक साथ',
  Batch: 'कई फोटो',
  'PDF Compressor': 'PDF छोटा करें',
  'Images to PDF': 'फोटो से PDF',
  'Img→PDF': 'फोटो→PDF',
  'Source code': 'सोर्स कोड',
  'Open-source licences': 'ओपन-सोर्स लाइसेंस',
  'Ad-free utility. Works offline once loaded; Deep Compress and HEIC photos after their first use.':
    'बिना विज्ञापन का टूल। एक बार खुलने के बाद ऑफलाइन भी चलता है; Deep Compress और HEIC फोटो पहली बार इस्तेमाल के बाद।',
  'Portal requirements can change each notification cycle. Always double-check dimensions, DPI, and KB limits against the latest official notification before submitting.':
    'पोर्टल के नियम हर नोटिफिकेशन में बदल सकते हैं। जमा करने से पहले साइज़, DPI और KB सीमा को ताज़ा आधिकारिक नोटिफिकेशन से ज़रूर मिलाएँ।',
  'Free, 100% client-side resizer and compressor for UPSC, SSC, IBPS, NEET, JEE, PAN, Passport Seva, US Visa, Schengen, UK Passport photos, signatures, and PDF size limits.':
    'UPSC, SSC, IBPS, NEET, JEE, PAN, Passport Seva, US वीज़ा, शेंगेन और UK पासपोर्ट की फोटो, हस्ताक्षर और PDF का साइज़ ठीक करने का मुफ्त टूल, जो पूरी तरह आपके डिवाइस पर चलता है।',
  'New {} update available': '{1} का नया अपडेट उपलब्ध है',
  'Reload when you finish your current edit.': 'अभी का काम पूरा करके रीलोड करें।',
  Reload: 'रीलोड करें',
  'Dismiss update notification': 'अपडेट की सूचना हटाएँ',

  // Preset picker
  'Portal preset picker': 'पोर्टल चुनें',
  '1. Choose Portal Preset': '1. अपना पोर्टल चुनें',
  'Selected:': 'चुना गया:',
  'Custom Dimensions & KB': 'अपना साइज़ और KB',
  Hide: 'छिपाएँ',
  Change: 'बदलें',
  'Search UPSC, PAN, Visa...': 'खोजें: UPSC, PAN, Visa...',
  'Search portal presets': 'पोर्टल खोजें',
  'Clear search': 'खोज मिटाएँ',
  'All ({})': 'सभी ({1})',
  'Indian Exams & Govt': 'भारतीय परीक्षाएँ और सरकारी',
  'Global & Visa': 'विदेश और वीज़ा',
  Custom: 'अपना साइज़',
  'Custom Size': 'अपना साइज़',
  Manual: 'खुद भरें',
  'Set exact px, mm, cm or inches, DPI, Min/Max KB & JPG/PNG.':
    'px, mm, cm या इंच, DPI, कम/ज़्यादा से ज़्यादा KB और JPG/PNG खुद चुनें।',
  'PDF Tool': 'PDF टूल',
  'No matching presets for “{}”. Try this instead:': '“{1}” के लिए कुछ नहीं मिला। इसे आज़माएँ:',
  'Checked on {}:': '{1} को जाँचा गया:',
  'Checked only through search results on {}, so please compare it with:':
    '{1} को सिर्फ खोज के नतीजों से जाँचा गया, इसलिए कृपया यहाँ मिलाएँ:',

  // Preset sources
  'UPSC photo and signature instructions': 'UPSC के फोटो और हस्ताक्षर निर्देश',
  'SSC CGL 2026 notice': 'SSC CGL 2026 का नोटिस',
  'IBPS PO 2026 notification': 'IBPS PO 2026 का नोटिफिकेशन',
  'NEET UG 2026 bulletin': 'NEET UG 2026 का बुलेटिन',
  'JEE Main 2027 bulletin': 'JEE Main 2027 का बुलेटिन',
  'Protean PAN instructions': 'Protean के PAN निर्देश',
  'UTIITSL scanning rules': 'UTIITSL के स्कैन नियम',
  'Embassy of India photo guide': 'भारतीय दूतावास की फोटो गाइड',
  'DigiLocker FAQ': 'DigiLocker के सवाल-जवाब',
  'US State Department photo rules': 'अमेरिकी विदेश विभाग के फोटो नियम',
  'Czech Foreign Ministry photo rules': 'चेक विदेश मंत्रालय के फोटो नियम',
  'GOV.UK digital photo rules': 'GOV.UK के डिजिटल फोटो नियम',
  'OCI website FAQ': 'OCI वेबसाइट के सवाल-जवाब',
  'High Commission of India OCI guide': 'भारतीय उच्चायोग की OCI गाइड',

  // Presets
  'UPSC Photograph': 'UPSC फोटो',
  'UPSC Photo': 'UPSC फोटो',
  'Square colour photo on plain white. Your face should fill about 75%.':
    'सादे सफेद बैकग्राउंड पर चौकोर रंगीन फोटो। चेहरा करीब 75% हिस्से में हो।',
  'UPSC also takes a live photo during the application and compares the two. Do not sign the photo. Use one taken recently: some 2026 notices say within 10 days of applications opening.':
    'UPSC आवेदन के समय लाइव फोटो भी लेता है और दोनों को मिलाता है। फोटो पर हस्ताक्षर न करें। फोटो हाल की हो: 2026 के कुछ नोटिस में आवेदन शुरू होने से 10 दिन के अंदर की फोटो माँगी गई है।',
  'UPSC Signature': 'UPSC हस्ताक्षर',
  'UPSC Sign': 'UPSC हस्ताक्षर',
  'Sign three times, one below the other, in black ink on plain white paper.':
    'सादे सफेद कागज़ पर काली स्याही से तीन बार, एक के नीचे एक हस्ताक्षर करें।',
  'UPSC now asks for a triple signature: three signatures stacked in one image, with a clear gap between them.':
    'UPSC अब तीन हस्ताक्षर माँगता है: एक ही इमेज में एक के नीचे एक, बीच में साफ जगह छोड़कर।',
  'SSC Photograph': 'SSC फोटो',
  'SSC Photo': 'SSC फोटो',
  'For older or other forms that ask for a 3.5×4.5 cm photo file.':
    'उन पुराने या दूसरे फॉर्म के लिए जिनमें 3.5×4.5 cm की फोटो फाइल माँगी जाती है।',
  'SSC 2026 exams take your photo live on the website or app, so there is no photo file to upload. A photo of an existing photo is rejected.':
    'SSC की 2026 परीक्षाओं में फोटो वेबसाइट या ऐप पर लाइव खींची जाती है, इसलिए फोटो फाइल अपलोड नहीं करनी होती। पहले से मौजूद फोटो की फोटो खींचकर देना मान्य नहीं है।',
  'SSC Signature': 'SSC हस्ताक्षर',
  'SSC Sign': 'SSC हस्ताक्षर',
  'Horizontal signature in dark ink (354×118 px @ 150 DPI).':
    'गहरी स्याही में आड़ा हस्ताक्षर (354×118 px @ 150 DPI)।',
  'SSC rejects blurred or very small signatures. The 2026 notice says about 6×2 cm, but its application steps also mention 4×2 cm.':
    'SSC धुंधले या बहुत छोटे हस्ताक्षर रद्द कर देता है। 2026 के नोटिस में करीब 6×2 cm लिखा है, पर उसी के आवेदन चरणों में 4×2 cm भी लिखा है।',
  'IBPS / SBI Photograph': 'IBPS / SBI फोटो',
  'IBPS/SBI Photo': 'IBPS/SBI फोटो',
  'Preferred passport crop for IBPS, SBI PO/Clerk & RRB forms.':
    'IBPS, SBI PO/क्लर्क और RRB फॉर्म के लिए पासपोर्ट साइज़ फोटो।',
  'IBPS / SBI Signature': 'IBPS / SBI हस्ताक्षर',
  'IBPS/SBI Sign': 'IBPS/SBI हस्ताक्षर',
  'Black ink on white paper; running handwriting only.':
    'सफेद कागज़ पर काली स्याही से, सामान्य लिखावट में।',
  'Do not sign in capital letters. A very light file gets a little hidden data to stay above 10 KB.':
    'कैपिटल अक्षरों में हस्ताक्षर न करें। बहुत हल्की फाइल में थोड़ा छिपा डेटा जोड़ा जाता है ताकि वह 10 KB से ऊपर रहे।',
  'NEET UG Passport Photo': 'NEET UG पासपोर्ट फोटो',
  'NEET Photo': 'NEET फोटो',
  'White background, 80% face coverage with ears visible.':
    'सफेद बैकग्राउंड, 80% हिस्से में चेहरा, कान दिखें।',
  'NEET also takes a live photo while you apply. The 2026 bulletin does not ask for your name or date on the photo.':
    'NEET में आवेदन के समय लाइव फोटो भी ली जाती है। 2026 के बुलेटिन में फोटो पर नाम या तारीख नहीं माँगी गई है।',
  'NEET UG Signature': 'NEET UG हस्ताक्षर',
  'NEET Sign': 'NEET हस्ताक्षर',
  'Signed in black pen on plain white paper.': 'सादे सफेद कागज़ पर काले पेन से हस्ताक्षर।',
  'JEE Main Photograph': 'JEE Main फोटो',
  'JEE Photo': 'JEE फोटो',
  'Plain white background, 80% face coverage, no goggles/mask.':
    'सादा सफेद बैकग्राउंड, 80% हिस्से में चेहरा, धूप का चश्मा या मास्क नहीं।',
  'JEE Main also takes a live photo while you apply. The scanned photo must be in colour.':
    'JEE Main में आवेदन के समय लाइव फोटो भी ली जाती है। स्कैन की हुई फोटो रंगीन होनी चाहिए।',
  'JEE Main Signature': 'JEE Main हस्ताक्षर',
  'JEE Sign': 'JEE हस्ताक्षर',
  'Clear dark signature on white paper.': 'सफेद कागज़ पर साफ, गहरा हस्ताक्षर।',
  'PAN Card (NSDL / Protean) Photo': 'PAN कार्ड (NSDL / Protean) फोटो',
  'PAN NSDL Photo': 'PAN NSDL फोटो',
  'Colour photo for Protean (formerly NSDL) PAN forms.':
    'Protean (पहले NSDL) के PAN फॉर्म के लिए रंगीन फोटो।',
  'Protean allows 20 KB on its digital-signature form and 50 KB on its e-Sign form. 20 KB works for both.':
    'Protean के डिजिटल हस्ताक्षर वाले फॉर्म में 20 KB और e-Sign वाले फॉर्म में 50 KB तक की सीमा है। 20 KB दोनों में चलेगा।',
  'PAN Card (NSDL / Protean) Signature': 'PAN कार्ड (NSDL / Protean) हस्ताक्षर',
  'PAN NSDL Sign': 'PAN NSDL हस्ताक्षर',
  'Signature for Protean (formerly NSDL) PAN forms.':
    'Protean (पहले NSDL) के PAN फॉर्म के लिए हस्ताक्षर।',
  'Protean allows 10 KB on its digital-signature form and 50 KB on its e-Sign form. 10 KB works for both.':
    'Protean के डिजिटल हस्ताक्षर वाले फॉर्म में 10 KB और e-Sign वाले फॉर्म में 50 KB तक की सीमा है। 10 KB दोनों में चलेगा।',
  'PAN Card (UTIITSL) Photo': 'PAN कार्ड (UTIITSL) फोटो',
  'PAN UTI Photo': 'PAN UTI फोटो',
  'Exact 213×213 px square, marked as 300 DPI.':
    'ठीक 213×213 px की चौकोर फोटो, 300 DPI जानकारी के साथ।',
  'PAN Card (UTIITSL) Signature': 'PAN कार्ड (UTIITSL) हस्ताक्षर',
  'PAN UTI Sign': 'PAN UTI हस्ताक्षर',
  'Black-and-white signature, marked as 600 DPI.':
    'ब्लैक-एंड-व्हाइट हस्ताक्षर, 600 DPI जानकारी के साथ।',
  'UTIITSL gives the DPI and KB limit but no pixel size, so 400×200 px is our choice.':
    'UTIITSL ने DPI और KB सीमा दी है, पर पिक्सेल साइज़ नहीं, इसलिए 400×200 px हमने चुना है।',
  'Passport Seva Photo (India)': 'Passport Seva फोटो (भारत)',
  'Passport Seva': 'Passport Seva',
  'Face fills 80–85% of the photo, plain white background, no glasses.':
    'चेहरा फोटो के 80–85% हिस्से में, सादा सफेद बैकग्राउंड, बिना चश्मे के।',
  'Indian missions ask for 630×810 px and suggest up to 200 KB. The photo must not be edited to change how you look.':
    'भारतीय दूतावास 630×810 px माँगते हैं और 200 KB तक की सलाह देते हैं। फोटो में चेहरे को एडिट करके न बदलें।',
  'Passport Seva Signature': 'Passport Seva हस्ताक्षर',
  'Passport Sign': 'पासपोर्ट हस्ताक्षर',
  'Wide 3:1 signature in black/dark blue ballpoint ink.':
    'काले या गहरे नीले बॉलपॉइंट पेन से 3:1 का चौड़ा हस्ताक्षर।',
  'Indian missions suggest up to 100 KB and give no pixel size, so 600×200 px is our choice.':
    'भारतीय दूतावास 100 KB तक की सलाह देते हैं और पिक्सेल साइज़ नहीं बताते, इसलिए 600×200 px हमने चुना है।',
  'Exam / EPFO Document PDF (300 KB)': 'परीक्षा / EPFO दस्तावेज़ PDF (300 KB)',
  'Document PDF 300 KB': 'दस्तावेज़ PDF 300 KB',
  'NTA and UPSC ask for certificates as 50–300 KB PDFs. Also common for EPFO.':
    'NTA और UPSC प्रमाणपत्र 50–300 KB की PDF में माँगते हैं। EPFO में भी यह आम है।',
  'Multi-page Govt PDF (1 MB)': 'कई पेज की सरकारी PDF (1 MB)',
  'Govt PDF 1 MB': 'सरकारी PDF 1 MB',
  'For portals with a 1 MB limit. DigiLocker itself accepts up to 10 MB.':
    '1 MB सीमा वाले पोर्टल के लिए। DigiLocker खुद 10 MB तक लेता है।',
  'US Visa / DV Lottery': 'US वीज़ा / DV लॉटरी',
  'US Visa': 'US वीज़ा',
  'Square 600×600 px photo that suits both DS-160 and the Diversity Visa.':
    '600×600 px की चौकोर फोटो, जो DS-160 और Diversity Visa दोनों के लिए सही है।',
  'Head height 50–69% of the photo, plain white or off-white background, no eyeglasses.':
    'सिर की ऊँचाई फोटो की 50–69%, सादा सफेद या ऑफ-व्हाइट बैकग्राउंड, बिना चश्मे के।',
  'Schengen Visa Photo': 'शेंगेन वीज़ा फोटो',
  'Schengen Visa': 'शेंगेन वीज़ा',
  '413×531 px at 300 DPI for digital pre-uploads & print labs.':
    'ऑनलाइन अपलोड और प्रिंट के लिए 300 DPI पर 413×531 px।',
  'Usual rule: head 32–36 mm high (70–80% of the photo) on a light background. Countries can differ, and the 500 KB limit is our choice.':
    'आम नियम: सिर की ऊँचाई 32–36 mm (फोटो की 70–80%), हल्का बैकग्राउंड। हर देश के नियम अलग हो सकते हैं, और 500 KB की सीमा हमने चुनी है।',
  'UK Passport Digital Photo': 'UK पासपोर्ट डिजिटल फोटो',
  'UK Passport': 'UK पासपोर्ट',
  'Meets GOV.UK minimum 600×750 px and 50 KB–10 MB requirement.':
    'GOV.UK के कम से कम 600×750 px और 50 KB–10 MB के नियम के अनुसार।',
  'GOV.UK crops the photo for you, so leave your head, shoulders and upper body in view. It must be taken in the last month, with no filters or edits.':
    'GOV.UK फोटो खुद क्रॉप करता है, इसलिए सिर, कंधे और शरीर का ऊपरी हिस्सा दिखने दें। फोटो पिछले एक महीने की हो, बिना फिल्टर या एडिट के।',
  'OCI Card Photo': 'OCI कार्ड फोटो',
  'OCI Photo': 'OCI फोटो',
  'Square photo on a plain light background that is not white. Face fills about 80%.':
    'सादे हल्के रंग के बैकग्राउंड पर चौकोर फोटो, सफेद नहीं। चेहरा करीब 80% हिस्सा भरे।',
  'The OCI website rejects photos on a white background. This tool does not change the background, so take the photo against a plain light colour. Sizes from 200×200 to 900×900 px are accepted.':
    'OCI वेबसाइट सफेद बैकग्राउंड वाली फोटो नहीं लेती। यह टूल बैकग्राउंड नहीं बदलता, इसलिए फोटो सादे हल्के रंग के सामने खींचें। 200×200 से 900×900 px तक की फोटो मान्य है।',
  'OCI Card Signature': 'OCI कार्ड हस्ताक्षर',
  'OCI Sign': 'OCI हस्ताक्षर',
  'Wide 3:1 signature. For a child who cannot sign, use a left thumb impression.':
    '3:1 का चौड़ा हस्ताक्षर। जो बच्चा हस्ताक्षर नहीं कर सकता, उसके बाएँ अँगूठे का निशान लगाएँ।',
  'Indian missions accept 3:1 signatures from 360×120 to 900×300 px, up to 200 KB. The signature box must not be left empty.':
    'भारतीय दूतावास 360×120 से 900×300 px तक के 3:1 हस्ताक्षर लेते हैं, 200 KB तक। हस्ताक्षर की जगह खाली न छोड़ें।',
  'Standard 2×2 inch Photo': '2×2 इंच फोटो',
  '2×2 inch': '2×2 इंच',
  '51×51 mm square at 300 DPI, for US prints and other portals.':
    '300 DPI पर 51×51 mm की चौकोर फोटो: US प्रिंट और दूसरे पोर्टल के लिए।',
  'The head size guide follows US rules, and the 200 KB limit is our choice. For an OCI card, use the OCI preset instead.':
    'सिर के आकार की गाइड US नियमों के अनुसार है, और 200 KB की सीमा हमारी चुनी हुई है। OCI कार्ड के लिए OCI वाला विकल्प चुनें।',
  'Exam / EPFO': 'परीक्षा / EPFO',
  'Govt portals': 'सरकारी पोर्टल',

  // Custom size
  'Custom dimensions and limits': 'अपना साइज़ और सीमा',
  'Custom Output Settings': 'अपनी सेटिंग',
  'Output: {}×{} px': 'आउटपुट: {1}×{2} px',
  Width: 'चौड़ाई',
  Height: 'ऊँचाई',
  Unit: 'इकाई',
  'Min KB (opt)': 'कम से कम KB (वैकल्पिक)',
  None: 'कोई नहीं',
  'Max KB': 'ज़्यादा से ज़्यादा KB',
  'Min KB is higher than Max KB, so {} KB is used for both.':
    'कम से कम KB, ज़्यादा से ज़्यादा KB से बड़ा है, इसलिए दोनों के लिए {1} KB लिया गया है।',
  'Output Format:': 'आउटपुट फॉर्मेट:',
  'Use {}–{}': '{1}–{2} के बीच रखें',

  // Photo tab
  '2. Upload Photo or Signature': '2. फोटो या हस्ताक्षर चुनें',
  'Tap or drop your photo / signature here': 'अपनी फोटो / हस्ताक्षर चुनने के लिए यहाँ दबाएँ या यहाँ छोड़ें',
  'Processed instantly in your browser — iPhone HEIC converts locally':
    'सब कुछ आपके ब्राउज़र में ही होता है — iPhone की HEIC फोटो भी यहीं बदलती है',
  '2. Crop & Adjust': '2. क्रॉप और ठीक करें',
  'Photo area {}×{} px · Final {}×{} px': 'फोटो का हिस्सा {1}×{2} px · पूरा साइज़ {3}×{4} px',
  'Locked to {}×{} px': 'साइज़ {1}×{2} px तय है',
  'Change Image': 'दूसरी इमेज चुनें',
  'Show face guide': 'चेहरे की गाइड दिखाएँ',
  'Zoom until the head, from hair to chin, ends between the two ovals: {}–{}% of the photo height, eyes near the dotted line.':
    'तब तक ज़ूम करें जब तक सिर (बालों से ठुड्डी तक) दोनों अंडाकार रेखाओं के बीच न आ जाए: फोटो की ऊँचाई का {1}–{2}%, आँखें बिंदुओं वाली रेखा के पास।',
  'This is a general guide, as this portal gives no head size. It is not saved in your photo.':
    'यह एक सामान्य गाइड है, क्योंकि इस पोर्टल ने सिर का साइज़ नहीं बताया है। यह आपकी फोटो में सेव नहीं होती।',
  'It is only a guide and is not saved in your photo.': 'यह सिर्फ मदद के लिए है और आपकी फोटो में सेव नहीं होती।',
  'Zoom out': 'छोटा दिखाएँ',
  'Zoom level': 'ज़ूम',
  'Zoom in': 'बड़ा दिखाएँ',
  'Flip H': 'दाएँ-बाएँ पलटें',
  'Flip V': 'ऊपर-नीचे पलटें',
  'Make a transparent background white':
    'पारदर्शी बैकग्राउंड को सफेद करें',
  'Recommended for JPG so transparent PNG areas do not turn black.':
    'JPG के लिए ज़रूरी, ताकि PNG का पारदर्शी हिस्सा काला न हो जाए।',
  'Signature Cleanup (Enhance)': 'हस्ताक्षर साफ करें',
  'For phone photos of signatures. Removes shadows, makes the paper white and the ink darker.':
    'फोन से खींचे हस्ताक्षर के लिए: परछाईं हटाता है, बैकग्राउंड सफेद और स्याही गहरी करता है।',
  'Whiten strength': 'सफेदी कितनी हो',
  'Signature cleanup strength': 'हस्ताक्षर कितना साफ हो',
  'Reach the minimum KB ({} KB)':
    'कम से कम KB पूरा करें ({1} KB)',
  'Adds hidden data only when the file is lighter than the portal allows. Your picture does not change.':
    'फाइल पोर्टल की सीमा से हल्की होने पर ही छिपा डेटा जोड़ता है। तस्वीर नहीं बदलती।',
  '3. Output Preview': '3. तैयार फाइल देखें',
  'Optimizing...': 'तैयार हो रहा है...',
  'Processed preview for {}': '{1} की तैयार फाइल',
  'Generating exact preview...': 'प्रीव्यू बन रहा है...',
  'Original:': 'मूल फाइल:',
  'Switch to JPG': 'JPG में बदलें',
  Dimensions: 'साइज़',
  'Exact pixels': 'ठीक इतने पिक्सेल',
  'File Size': 'फाइल साइज़',
  'Limit: {}': 'सीमा: {1}',
  Format: 'फॉर्मेट',
  Download: 'डाउनलोड करें',
  'Unable to load image.': 'इमेज नहीं खुली।',
  'Could not create this file. Your browser may be low on memory. Try a smaller output size, close other tabs, or choose another image.':
    'यह फाइल नहीं बन सकी। शायद ब्राउज़र में मेमोरी कम है। छोटा साइज़ आज़माएँ, दूसरे टैब बंद करें या दूसरी इमेज चुनें।',
  'Ready to upload — matches portal limits': 'अपलोड के लिए तैयार — पोर्टल की सीमा के अंदर',
  'The file was too light, so {} of hidden data was added to reach {} KB. Your picture looks exactly the same.':
    'फाइल बहुत हल्की थी, इसलिए {2} KB तक लाने के लिए {1} छिपा डेटा जोड़ा गया। तस्वीर बिल्कुल वैसी ही दिखती है।',
  'Exact dimensions ({}×{} px) and file size within {}.': 'साइज़ ठीक {1}×{2} px और फाइल {3} की सीमा में है।',
  'Smaller than minimum {} KB': 'कम से कम {1} KB से छोटी है',
  'Your picture is clear, but the file is too light. Turn on "Reach the minimum KB" below so the portal does not reject it.':
    'तस्वीर साफ है, पर फाइल बहुत हल्की है। नीचे “कम से कम KB पूरा करें” चालू करें ताकि पोर्टल इसे रद्द न करे।',
  'This PNG is lighter than the portal allows. Choose JPG so the app can reach the minimum KB.':
    'यह PNG पोर्टल की सीमा से हल्की है। JPG चुनें ताकि ऐप कम से कम KB पूरा कर सके।',
  'PNG exceeds {} limit': 'PNG {1} की सीमा से बड़ी है',
  'A PNG only gets lighter when the picture gets smaller. Switch to JPG to meet the KB limit, or choose a smaller width and height.':
    'PNG तभी हल्की होती है जब तस्वीर छोटी हो। KB सीमा के लिए JPG चुनें या चौड़ाई और ऊँचाई घटाएँ।',
  'Cannot fit under {} at {}×{} px': '{2}×{3} px पर फाइल {1} में नहीं आ सकती',
  'Even at the lowest quality, a picture this large is over the KB limit. Choose a smaller width and height, or raise Max KB.':
    'सबसे कम क्वालिटी पर भी इतनी बड़ी तस्वीर KB सीमा से ऊपर है। चौड़ाई और ऊँचाई घटाएँ या ज़्यादा से ज़्यादा KB बढ़ाएँ।',
  'Quality {}%': 'क्वालिटी {1}%',
  'Signature cleanup ON': 'हस्ताक्षर साफ किया गया',
  'Name & Date stamp': 'नाम और तारीख',
  '{} bytes of hidden data':
    '{1} बाइट छिपा डेटा',
  'Transparent background kept':
    'पारदर्शी बैकग्राउंड बना रहा',

  // Name and date strip
  'Add Name & Date Stamp': 'नाम और तारीख जोड़ें',
  'Adds a white strip with your name and photo date (DOP) inside the exact photo size, for portals that ask for it.':
    'फोटो के तय साइज़ के अंदर ही सफेद पट्टी पर आपका नाम और फोटो की तारीख (DOP) जोड़ता है, उन पोर्टल के लिए जो यह माँगते हैं।',
  'Name & Date stamps are normally used on photographs, not signatures.':
    'नाम और तारीख आम तौर पर फोटो पर लगाए जाते हैं, हस्ताक्षर पर नहीं।',
  'Full Name': 'पूरा नाम',
  UPPERCASE: 'बड़े अक्षर (ABC)',
  'Date of Photograph': 'फोटो की तारीख',
  'Date Format': 'तारीख का फॉर्मेट',
  'Strip Height': 'पट्टी की ऊँचाई',
  compact: 'छोटी',
  standard: 'सामान्य',
  'Prefix with **“DOP: ”**': 'आगे **“DOP: ”** लिखें',
  '1px black divider line': '1px की काली रेखा',
  'Exact output remains **{}×{} px** (photo {}×{} px + stamp strip {} px)':
    'पूरा साइज़ **{1}×{2} px** ही रहेगा (फोटो {3}×{4} px + पट्टी {5} px)',
  'Date:': 'तारीख:',

  // Result card
  PASS: 'ठीक है',
  REVIEW: 'जाँच लें',
  ADJUST: 'बदलाव करें',
  READY: 'तैयार',
  'Try again':
    'फिर कोशिश करें',
  'Opening the PDF tool...':
    'PDF टूल खुल रहा है...',
  'This tool could not be loaded. Check your internet connection and try again. If that does not help, reload the page.':
    'यह टूल नहीं खुला। इंटरनेट जाँचें और फिर कोशिश करें। फिर भी न खुले तो पेज रीलोड करें।',
  'Your picture does not fill the whole box, so the file has an empty border. Zoom in or drag the picture until it covers the box.':
    'आपकी तस्वीर पूरे बॉक्स में नहीं भरी है, इसलिए फाइल में खाली किनारा है। तस्वीर को ज़ूम करें या खिसकाएँ ताकि वह पूरा बॉक्स भर दे।',
  'Right size, but part of the photo is empty':
    'साइज़ सही है, पर फोटो का कुछ हिस्सा खाली है',
  'Save to Photos or share': 'Photos में सेव या शेयर करें',
  Share: 'शेयर करें',
  'Right size, but it will look blurry': 'साइज़ सही है, पर फोटो धुंधली दिखेगी',
  'Only {} px of your picture is used, stretched to {} px. Zoom out, or choose a larger, clearer picture.':
    'आपकी तस्वीर का सिर्फ {1} px हिस्सा इस्तेमाल हो रहा है, जिसे {2} px तक खींचा गया है। ज़ूम कम करें या बड़ी और साफ तस्वीर चुनें।',
  'Only {} px of your picture is used, stretched to {} px. Choose a larger, clearer picture.':
    'आपकी तस्वीर का सिर्फ {1} px हिस्सा इस्तेमाल हो रहा है, जिसे {2} px तक खींचा गया है। बड़ी और साफ तस्वीर चुनें।',
  'The original is too small, so this will look blurry.': 'मूल फोटो बहुत छोटी है, इसलिए यह धुंधली दिखेगी।',
  '{} blurry': '{1} धुंधली',
  '(still in the ZIP)': '(ZIP में शामिल)',
  'Download {}': '{1} डाउनलोड करें',
  'Exact output: {} ({}) — 1 KB = 1,024 B shown; limits verified strictly.':
    'सही साइज़: {1} ({2}) — यहाँ 1 KB = 1,024 B है; सीमा सख्ती से जाँची गई है।',

  // Batch
  'Batch limit reached ({} files max per run to keep mobile memory stable). Clear or remove items first.':
    'एक बार में ज़्यादा से ज़्यादा {1} फाइलें चलती हैं, ताकि मोबाइल की मेमोरी न भरे। पहले कुछ फाइलें हटाएँ।',
  'Added the first {} file{} (soft cap: {} files max per batch for mobile stability).':
    'पहली {1} फाइलें जोड़ी गईं (एक बार में ज़्यादा से ज़्यादा {3} फाइलें)।',
  'Failed to process image.': 'इमेज तैयार नहीं हो सकी।',
  'Could not build ZIP file.': 'ZIP फाइल नहीं बन सकी।',
  '2. Resize Strategy & Bulk Options': '2. साइज़ बदलने का तरीका',
  'Smart Center Crop': 'बीच से क्रॉप',
  'Fills the whole photo without stretching it. Best for photos of people.':
    'बिना खिंचाव के पूरा फ्रेम भरता है — फोटो के लिए सबसे अच्छा।',
  'Fit Inside with White Padding': 'सफेद किनारों के साथ पूरा दिखाएँ',
  'Keeps 100% of document edges visible — best for certificates & marksheets.':
    'दस्तावेज़ का कोई किनारा नहीं कटता — प्रमाणपत्र और मार्कशीट के लिए सबसे अच्छा।',
  'Apply Signature Cleanup': 'हस्ताक्षर साफ करें',
  'Auto-convert HEIC': 'HEIC अपने आप बदलें',
  'Safe Min-KB pad ({} KB)': 'कम से कम KB पूरा करें ({1} KB)',
  '3. Add Files & Process Queue ({}/{})': '3. फाइलें जोड़ें और तैयार करें ({1}/{2})',
  'Files are done one at a time on your device, so your phone does not slow down.':
    'फाइलें आपके ब्राउज़र में एक-एक करके तैयार होती हैं, ताकि मोबाइल पर बोझ न पड़े।',
  'Clear All': 'सब हटाएँ',
  'Add more photos or scans': 'और फोटो या स्कैन जोड़ें',
  'Tap or drop up to {} images': '{1} तक इमेज चुनने के लिए यहाँ दबाएँ या यहाँ छोड़ें',
  'All files resize locally to the same preset & KB target':
    'सभी फाइलें एक ही साइज़ और KB सीमा में बदलेंगी',
  '{} (up to {} files)': '{1} ({2} फाइलों तक)',
  'Settings changed. Click “Process All Files” to refresh outputs.':
    'सेटिंग बदल गई है। नई फाइलें बनाने के लिए फिर से तैयार करने का बटन दबाएँ।',
  'Processing {} of {}...': '{2} में से {1} तैयार हो रही है...',
  'Process 1 File': '1 फाइल तैयार करें',
  'Process All {} Files': 'सभी {1} फाइलें तैयार करें',
  'Download All as ZIP ({} passed)': 'सब ZIP में डाउनलोड करें ({1} ठीक)',
  'Summary:': 'नतीजा:',
  '{} passed': '{1} ठीक',
  '{} need review': '{1} को जाँचना है',
  '(excluded from ZIP)': '(ZIP में शामिल नहीं)',
  ERROR: 'गड़बड़ी',
  'OVER MAX': 'सीमा से बड़ी',
  WORKING: 'चल रहा है',
  IMG: 'इमेज',
  'hidden data added':
    'छिपा डेटा जोड़ा गया',
  '{} → target {}×{} px ({})': '{1} → लक्ष्य {2}×{3} px ({4})',
  'Remove {}': '{1} हटाएँ',
  'No passed files are ready to export yet.': 'अभी कोई ठीक फाइल तैयार नहीं है।',

  // Images to PDF
  'A4 (Auto-rotate)': 'A4 (अपने आप घूमे)',
  'Matches portrait or landscape': 'खड़े या आड़े पेज के अनुसार',
  'A4 Portrait': 'A4 खड़ा',
  'Fixed vertical A4 pages': 'सभी पेज खड़े A4',
  'Fit to Image': 'इमेज के बराबर',
  'Zero borders, exact ratio': 'बिना किनारे, सही अनुपात',
  'Could not load "{}".': '“{1}” नहीं खुली।',
  'Preparing {} image{}...': '{1} इमेज तैयार हो रही हैं...',
  'Failed to build PDF.': 'PDF नहीं बन सकी।',
  '1. Add Document Photos ({})': '1. दस्तावेज़ की फोटो जोड़ें ({1})',
  'Combine ID front & back, certificates, or multi-page forms into one PDF.':
    'ID के दोनों तरफ, प्रमाणपत्र या कई पेज के फॉर्म को एक PDF में जोड़ें।',
  'Add more photos': 'और फोटो जोड़ें',
  'Tap or drop one or more document photos':
    'दस्तावेज़ की एक या ज़्यादा फोटो चुनने के लिए यहाँ दबाएँ या यहाँ छोड़ें',
  'Drag cards or use arrows below to set exact page order · HEIC supported':
    'पेज का क्रम बदलने के लिए कार्ड खींचें या नीचे के तीर दबाएँ · HEIC भी चलेगी',
  'JPG, PNG, WebP or HEIC': 'JPG, PNG, WebP या HEIC',
  '{} (multiple)': '{1} (एक से ज़्यादा)',
  'Page {} preview': 'पेज {1} का प्रीव्यू',
  ' • Rotated {}°': ' • {1}° घुमाया गया',
  'Move page {} up': 'पेज {1} ऊपर करें',
  'Move page {} down': 'पेज {1} नीचे करें',
  'Rotate page {} 90 degrees': 'पेज {1} को 90 डिग्री घुमाएँ',
  'Remove page {}': 'पेज {1} हटाएँ',
  '2. Page Fit & Max PDF Size': '2. पेज और PDF का साइज़',
  'Max Total PDF Size': 'पूरी PDF का ज़्यादा से ज़्यादा साइज़',
  'Clean white A4 margin': 'A4 पर सफेद किनारा',
  'Black and white (smaller file, sharper text)':
    'ब्लैक-एंड-व्हाइट (छोटी फाइल, साफ अक्षर)',
  'Building PDF...': 'PDF बन रही है...',
  'Add images above to create PDF': 'PDF बनाने के लिए ऊपर इमेज जोड़ें',
  'Create {}-Page PDF (≤ {} KB)': '{1} पेज की PDF बनाएँ (≤ {2} KB)',
  'PDF created under target — review readability': 'PDF सीमा में बन गई — पढ़कर जाँच लें',
  'Portal PDF ready for upload': 'PDF अपलोड के लिए तैयार है',
  'A4 Auto-rotate': 'A4 अपने आप घूमे',
  Pages: 'पेज',
  Resolution: 'रेज़ोल्यूशन',
  'Exact ratio': 'सही अनुपात',
  'A4 page': 'A4 पेज',

  // PDF compressor
  Cancel: 'रोकें',
  'Custom Max Size (KB):': 'ज़्यादा से ज़्यादा साइज़ (KB):',
  'Could not fit strictly under {} KB': '{1} KB के अंदर नहीं आ सकी',
  'Black and white':
    'ब्लैक-एंड-व्हाइट',
  Colour: 'रंगीन',
  'Final Size': 'नया साइज़',
  'Target: ≤ {} KB': 'लक्ष्य: ≤ {1} KB',
  'Target: ≤ {}': 'लक्ष्य: ≤ {1}',
  'Please choose a valid PDF file (.pdf).': 'कृपया सही PDF फाइल (.pdf) चुनें।',
  'Unable to open PDF.': 'PDF नहीं खुली।',
  'Getting Deep Compress ready...':
    'Deep Compress तैयार हो रहा है...',
  'Preparing {} page{}...': '{1} पेज तैयार हो रहे हैं...',
  'Rendering Page 1 sharpness preview...': 'पेज 1 का प्रीव्यू बन रहा है...',
  'PDF compression failed.': 'PDF छोटी नहीं हो सकी।',
  '1. Pick Target PDF Size & Quality Mode': '1. PDF का साइज़ और तरीका चुनें',
  'Preset active:': 'चुना गया:',
  'Smart Mode keeps typed text sharp and searchable, and shrinks only the heavy pictures.':
    'Smart Mode डिजिटल PDF के अक्षर साफ और खोजने लायक रखता है, सिर्फ भारी इमेज छोटी करता है।',
  'Any KB': 'कोई भी KB',
  'Fast Smart Mode': 'Fast Smart Mode (तेज़)',
  'Fast, with no extra download. Keeps text sharp and shrinks only the pictures.':
    'तेज़, बिना अलग डाउनलोड के। अक्षर साफ रहते हैं, सिर्फ तस्वीरें छोटी होती हैं।',
  'Deep Compress': 'Deep Compress',
  Sharpest: 'सबसे साफ',
  'Also shrinks the fonts. Downloads about 12 MB, only once.':
    'फॉन्ट भी छोटे करता है। करीब 12 MB सिर्फ एक बार डाउनलोड होता है।',
  'Force Smaller':
    'Force Smaller (पेज को फोटो बनाएँ)',
  'Turns every page into a picture to reach very small sizes. Small text may look blurry.':
    'बहुत छोटे साइज़ के लिए हर पेज को तस्वीर बना देता है। छोटे अक्षर धुंधले दिख सकते हैं।',
  '**Works on your own device:** Deep Compress downloads about 12 MB the first time and then also works offline. Your PDF is never uploaded. Best for long PDFs and PDFs that mix English and Hindi.':
    '**आपके अपने डिवाइस पर चलता है:** Deep Compress पहली बार करीब 12 MB डाउनलोड करता है, फिर ऑफलाइन भी चलता है। आपकी PDF कभी अपलोड नहीं होती। लंबी PDF और हिंदी-अंग्रेज़ी मिली PDF के लिए सबसे अच्छा।',
  'Black and white (sharper text, smaller file)':
    'ब्लैक-एंड-व्हाइट (साफ अक्षर, छोटी फाइल)',
  'For scanned certificates and letters. Makes the paper white and removes the colours.':
    'स्कैन किए प्रमाणपत्र/पत्र का बैकग्राउंड सफेद करता है और रंग हटाता है।',
  '2. Upload & Compress PDF': '2. PDF चुनें और छोटा करें',
  'Change PDF': 'दूसरी PDF चुनें',
  'Reading PDF locally...': 'PDF पढ़ी जा रही है...',
  'Tap or drop your PDF here': 'अपनी PDF चुनने के लिए यहाँ दबाएँ या यहाँ छोड़ें',
  'Typed text stays sharp, and scanned PDFs get smaller':
    'डिजिटल अक्षर साफ रहते हैं; स्कैन की हुई PDF ऑफलाइन भी छोटी होती है',
  'PDF files only': 'सिर्फ PDF फाइलें',
  '1 page': '1 पेज',
  '{} pages': '{1} पेज',
  page: 'पेज',
  pages: 'पेज',
  'Scanned / image PDF': 'स्कैन / इमेज वाली PDF',
  'Scan with searchable text': 'खोजने लायक अक्षरों वाला स्कैन',
  'Digital text detected': 'डिजिटल अक्षर मिले',
  'This PDF is digitally signed. Compressing it breaks the signature.':
    'इस PDF पर डिजिटल हस्ताक्षर है। छोटा करने पर वह हस्ताक्षर अमान्य हो जाएगा।',
  'The new copy will look the same, but it can no longer be verified as genuine. This is common with DigiLocker, Aadhaar and eSign files.':
    'नई कॉपी वैसी ही दिखेगी, पर उसके असली होने की जाँच नहीं हो सकेगी। DigiLocker, आधार और eSign की फाइलों में अक्सर ऐसे हस्ताक्षर होते हैं।',
  'Upload the original if the portal accepts its size, and always keep the original file.':
    'अगर पोर्टल मूल फाइल का साइज़ लेता है तो मूल फाइल ही अपलोड करें, और उसे हमेशा संभालकर रखें।',
  '**Tight budget:** {} KB across {} pages is only **{} KB/page**.':
    '**सीमा बहुत कम है:** {2} पेज के लिए {1} KB यानी सिर्फ **{3} KB प्रति पेज**।',
  '{} keeps the text sharp, not blurry.':
    '{1} में अक्षर साफ रहेंगे।',
  'Small text may look blurry at this limit — raising the target helps keep letters sharp.':
    'इस सीमा पर छोटे अक्षर धुंधले हो सकते हैं — साइज़ बढ़ाने से अक्षर साफ रहेंगे।',
  'Use {}': '{1} चुनें',
  'Already under {} KB — zero quality loss needed!': 'पहले से {1} KB से छोटी है — कुछ करने की ज़रूरत नहीं!',
  'Your PDF is currently {}. You can download it as-is or optimize it below.':
    'आपकी PDF अभी {1} की है। इसे ऐसे ही डाउनलोड करें या नीचे और छोटा करें।',
  'Download Original': 'मूल फाइल डाउनलोड करें',
  '**This PDF is locked against editing,** so Fast Smart Mode can’t change it. These modes make a new copy instead, and the copy won’t have the lock.':
    '**इस PDF में बदलाव करने पर रोक है,** इसलिए Fast Smart Mode इसे नहीं बदल सकता। नीचे के तरीके एक नई कॉपी बनाते हैं, जिसमें यह रोक नहीं होगी।',
  'Deep Compress (stays searchable)': 'Deep Compress (अक्षर खोजने लायक रहेंगे)',
  'Deep Compress (text stays sharp)': 'Deep Compress (अक्षर साफ रहेंगे)',
  'Compressing PDF...': 'PDF छोटी हो रही है...',
  'Deep Compress PDF (Target ≤ {} KB)':
    'Deep Compress से छोटा करें (लक्ष्य ≤ {1} KB)',
  'Optimize PDF (Keep Text {} · Target ≤ {} KB)': 'PDF छोटी करें (अक्षर {1} रहेंगे · लक्ष्य ≤ {2} KB)',
  Searchable: 'खोजने लायक',
  searchable: 'खोजने लायक',
  Sharp: 'साफ',
  sharp: 'साफ',
  'Compress PDF to ≤ {} KB': 'PDF को ≤ {1} KB करें',
  'Compressed under target — searchable text kept': 'सीमा में आ गई — अक्षर खोजने लायक रहे',
  'Compressed. The text is still fully sharp.':
    'छोटी हो गई — अक्षर पूरी तरह साफ रहे!',
  'Text kept {} at {} (above {} KB)': 'अक्षर {1} रहे, साइज़ {2} ({3} KB से ज़्यादा)',
  'Compressed under target — review text zoom': 'सीमा में आ गई — ज़ूम करके अक्षर जाँच लें',
  'Compressed cleanly under target limit': 'सीमा के अंदर अच्छी तरह छोटी हो गई',
  'This is a scan, so the letters are part of the page picture. Check them in the preview.':
    'यह स्कैन है, इसलिए अक्षर पेज की फोटो का हिस्सा हैं। प्रीव्यू में जाँच लें।',
  'Digital signature no longer valid': 'डिजिटल हस्ताक्षर अब मान्य नहीं',
  'Searchable text kept': 'अक्षर खोजने लायक रहे',
  'Text fully sharp':
    'अक्षर पूरी तरह साफ',
  'Images ≤ {} DPI': 'इमेज ≤ {1} DPI',
  '{}/{} images shrunk': '{2} में से {1} इमेज छोटी हुईं',
  '{} duplicate{} merged': '{1} दोहराई चीज़ें मिलाई गईं',
  'Try Deep Compress':
    'Deep Compress आज़माएँ',
  Saved: 'बचत',
  'From {}': 'पहले {1}',
  'Text Quality': 'अक्षरों की क्वालिटी',
  Scanned: 'स्कैन',
  'Searchable text intact': 'अक्षर खोजने लायक',
  'Page 1 Readability Preview': 'पेज 1 पढ़कर देखें',
  Full: 'पूरा',
  '100% Zoom': '100% ज़ूम',
  'Compressed PDF page 1 100% text sharpness crop': 'छोटी की गई PDF के पेज 1 का 100% ज़ूम',
  'Compressed PDF page 1 preview': 'छोटी की गई PDF के पेज 1 का प्रीव्यू',
  'Where the remaining {} lives': 'बचे हुए {1} में क्या है',
  'Images: {} → {}': 'इमेज: {1} → {2}',
  'Fonts':
    'फॉन्ट',
  'Keeps text sharp': 'अक्षर साफ रखते हैं',
  Images: 'इमेज',
  '{} optimized': '{1} छोटी हुईं',
  'Text and lines':
    'अक्षर और रेखाएँ',
  'Structure / Other': 'ढाँचा / अन्य',
  '{} removed':
    '{1} हटाया गया',
  'Needed in every PDF':
    'हर PDF में ज़रूरी',

  // Progress and errors
  'Opening the saved copy of Deep Compress...':
    'सेव किया हुआ Deep Compress खुल रहा है...',
  'Downloading Deep Compress (about 12 MB, only once)...':
    'Deep Compress डाउनलोड हो रहा है (करीब 12 MB, सिर्फ एक बार)...',
  'Starting Deep Compress...':
    'Deep Compress शुरू हो रहा है...',
  'Could not load Deep Compress. Check your internet connection, reload the page and try again. After its first use it also works offline.':
    'Deep Compress नहीं खुला। इंटरनेट जाँचें, पेज रीलोड करें और फिर कोशिश करें। पहली बार इस्तेमाल के बाद यह ऑफलाइन भी चलता है।',
  'Rebuilding the PDF and shrinking its fonts...':
    'PDF दोबारा बन रही है और फॉन्ट घटाए जा रहे हैं...',
  'This PDF is encrypted — remove the password before compressing.':
    'इस PDF पर पासवर्ड है — छोटा करने से पहले पासवर्ड हटाएँ।',
  'Deep Compress stopped early (code {})':
    'Deep Compress बीच में रुक गया (कोड {1})',
  'Deep Compress could not open this file as a PDF.':
    'Deep Compress इस फाइल को PDF की तरह नहीं खोल सका।',
  'Deep Compress skipped a page: {}':
    'Deep Compress से एक पेज छूट गया: {1}',
  'Deep Compress did not produce a PDF.':
    'Deep Compress से PDF नहीं बनी।',
  'Could not decode this image. Please try a JPG, PNG, or WebP file.':
    'यह इमेज नहीं खुली। कृपया JPG, PNG या WebP फाइल आज़माएँ।',
  'Browser failed to encode the image.': 'ब्राउज़र इमेज तैयार नहीं कर सका।',
  'Add at least one page to create a PDF.': 'PDF बनाने के लिए कम से कम एक पेज जोड़ें।',
  'Compressing page {} of {} ({} DPI)...': '{2} में से पेज {1} छोटा हो रहा है ({3} DPI)...',
  'Building final PDF ({} DPI)...': 'PDF पूरी हो रही है ({1} DPI)...',
  'Resolution dropped to {} DPI across {} pages (~{} KB/page) — small text will look blurry. Raise the target size or, for a PDF with digital text, try Fast Smart Mode.':
    '{2} पेज के लिए रेज़ोल्यूशन {1} DPI करना पड़ा (~{3} KB प्रति पेज) — छोटे अक्षर धुंधले दिखेंगे। साइज़ बढ़ाएँ या, डिजिटल अक्षरों वाली PDF हो तो, Fast Smart Mode आज़माएँ।',
  'Compressed at {} DPI (~{} KB/page). Check the "100% Zoom" preview below. If small text looks blurry, turn on Black and white or raise the target KB.':
    '{1} DPI पर छोटी हुई (~{2} KB प्रति पेज)। 100% ज़ूम में देखें — छोटे अक्षर साफ न हों तो ब्लैक-एंड-व्हाइट चुनें या KB बढ़ाएँ।',
  'The picture quality had to be lowered a lot to fit this limit. Check the "100% Zoom" preview below to see if the text is clear enough.':
    'इस सीमा में लाने के लिए क्वालिटी काफी घटानी पड़ी। 100% ज़ूम में देखें कि अक्षर ठीक से पढ़े जा रहे हैं।',
  'Could not compress this PDF.': 'यह PDF छोटी नहीं हो सकी।',
  'Even at {} DPI and the lowest quality, this {}-page PDF is still over {} KB. Turn on Black and white, remove pages you do not need, or raise the KB limit.':
    '{1} DPI और सबसे कम क्वालिटी पर भी {2} पेज की यह PDF {3} KB में नहीं आई। ब्लैक-एंड-व्हाइट चुनें, फालतू पेज हटाएँ या KB सीमा बढ़ाएँ।',
  'Balanced (150 DPI images, sharp text)': 'संतुलित (150 DPI इमेज, साफ अक्षर)',
  'Strong (120 DPI images, sharp text)': 'ज़्यादा (120 DPI इमेज, साफ अक्षर)',
  'Compact (96 DPI images, sharp text)': 'और ज़्यादा (96 DPI इमेज, साफ अक्षर)',
  'Maximum (72 DPI images, sharp text)': 'सबसे ज़्यादा (72 DPI इमेज, साफ अक्षर)',
  'Original kept (already smaller)': 'मूल फाइल रखी गई (पहले से छोटी है)',
  'Could not start Deep Compress. Reload the page and try again, or use Fast Smart Mode.':
    'Deep Compress शुरू नहीं हुआ। पेज रीलोड करके फिर कोशिश करें या Fast Smart Mode चुनें।',
  'Deep Compress ({} DPI images, sharp text) — pass {}/{}...': 'Deep Compress ({1} DPI इमेज, साफ अक्षर) — चरण {2}/{3}...',
  'Deep Compress could not make this PDF smaller than its original {} KB without blurring the text, so the original was kept.':
    'अक्षर साफ रखते हुए Deep Compress इस PDF को {1} KB से छोटा नहीं कर सका, इसलिए मूल फाइल ही रखी गई है।',
  'The text is still fully sharp at {} KB, with pictures reduced to {} DPI. To get under {} KB, raise the target or use "Force Smaller".':
    'अक्षर पूरी तरह साफ हैं, साइज़ {1} KB (तस्वीरें {2} DPI)। {3} KB से नीचे लाने के लिए सीमा बढ़ाएँ या “Force Smaller” चुनें।',
  'This PDF has no pages.': 'इस PDF में कोई पेज नहीं है।',
  'This PDF is password-protected. Please unlock it first (or print to PDF) and try again.':
    'इस PDF पर पासवर्ड लगा है। पहले पासवर्ड हटाएँ (या “Print to PDF” करें) और फिर कोशिश करें।',
  'Could not read this PDF file. It may be corrupted or an unsupported format.':
    'यह PDF नहीं पढ़ी जा सकी। शायद फाइल खराब है या इसका फॉर्मेट समर्थित नहीं है।',
  'Could not load the decoder for the scanned images in this PDF, so pages would come out blank. Check your connection, choose the PDF again and retry.':
    'इस PDF की स्कैन इमेज खोलने वाला हिस्सा लोड नहीं हुआ, इसलिए पेज खाली आते। इंटरनेट जाँचें, PDF दोबारा चुनें और फिर कोशिश करें।',
  'Optimizing images (crisp)': 'इमेज छोटी हो रही हैं (साफ)',
  'Optimizing images (balanced)': 'इमेज छोटी हो रही हैं (संतुलित)',
  'Optimizing images (compact)': 'इमेज छोटी हो रही हैं (ज़्यादा)',
  'Optimizing images (strong)': 'इमेज छोटी हो रही हैं (सबसे ज़्यादा)',
  'Inspecting PDF structure (keeping text sharp)...': 'PDF जाँची जा रही है (अक्षर साफ रहेंगे)...',
  'Fast Smart Mode could not rewrite this PDF. Try Deep Compress or Force Smaller instead.':
    'Fast Smart Mode इस PDF को नहीं बदल सका। Deep Compress या Force Smaller आज़माएँ।',
  'Repacking the {}-page PDF...':
    '{1} पेज की PDF दोबारा पैक हो रही है...',
  '{}: {} of {}...': '{1}: {3} में से {2}...',
  '{} at {} KB ({} image{} compressed{}).{} Reaching {} KB across {} pages (~{} KB/page) otherwise requires a higher limit or "Force Smaller".':
    'अक्षर बने रहे, साइज़ {2} KB ({3} इमेज छोटी हुईं)। {8} पेज को {7} KB में लाने के लिए (~{9} KB प्रति पेज) साइज़ बढ़ाएँ या “Force Smaller” चुनें।',
  'Canvas 2D context is unavailable.': 'ब्राउज़र इमेज नहीं बना सका। दूसरे टैब बंद करके फिर कोशिश करें।',
  'Converting iPhone HEIC photo locally...': 'iPhone की HEIC फोटो आपके डिवाइस पर बदली जा रही है...',
  'Could not load the iPhone photo (HEIC) converter. Check your internet connection, reload the page and try again. After its first use it also works offline.':
    'iPhone फोटो (HEIC) बदलने वाला टूल नहीं खुला। इंटरनेट जाँचें, पेज रीलोड करें और फिर कोशिश करें। पहली बार इस्तेमाल के बाद यह ऑफलाइन भी चलता है।',
  'Unsupported file "{}". Please select a JPG, PNG, WebP, or HEIC image.':
    '“{1}” फाइल नहीं चलेगी। कृपया JPG, PNG, WebP या HEIC इमेज चुनें।',
  '"{}" is an iPhone HEIC photo. Enable "Auto-convert HEIC" or convert it to JPG/PNG first.':
    '“{1}” iPhone की HEIC फोटो है। “HEIC अपने आप बदलें” चालू करें या पहले इसे JPG/PNG में बदलें।',
  'Could not decode "{}" locally. The HEIC/HEIF file may be corrupted or use an unsupported variant — please export it as JPG or PNG and try again.':
    '“{1}” नहीं खुली। शायद HEIC/HEIF फाइल खराब है या उसका प्रकार समर्थित नहीं है — उसे JPG या PNG में बदलकर फिर कोशिश करें।',

  // FAQ
  'Frequently Asked Questions': 'अक्सर पूछे जाने वाले सवाल',
  'Are my photos, signatures, or PDFs uploaded to any server?':
    'क्या मेरी फोटो, हस्ताक्षर या PDF किसी सर्वर पर अपलोड होती हैं?',
  'No. {} does all the work on your own phone or computer, and your files never leave it. Once the page has opened, you can even turn off the internet and keep using it. Only Deep Compress and iPhone HEIC photos need the internet the first time. After that they are saved on your device.':
    'नहीं। {1} सारा काम आपके अपने फोन या कंप्यूटर पर करता है और आपकी फाइलें उससे बाहर नहीं जातीं। पेज खुलने के बाद आप इंटरनेट बंद करके भी इसे चला सकते हैं। सिर्फ Deep Compress और iPhone की HEIC फोटो के लिए पहली बार इंटरनेट चाहिए। उसके बाद वे आपके डिवाइस पर सेव रहते हैं।',
  'How does my photo stay clear under a small KB limit?':
    'कम KB में भी फोटो साफ कैसे रहती है?',
  'It tries many quality levels, measures the real size of each file, and keeps the clearest one that fits under the portal limit. If your original photo is too small or already blurry, no tool can make it sharp again, so start with a clear photo.':
    'यह कई क्वालिटी आज़माता है, हर फाइल का असली साइज़ नापता है और पोर्टल की सीमा में आने वाली सबसे साफ फाइल रखता है। अगर मूल फोटो बहुत छोटी या पहले से धुंधली है, तो कोई भी टूल उसे साफ नहीं कर सकता, इसलिए साफ फोटो से शुरू करें।',
  'Why does the app add hidden data to a small signature?':
    'छोटे हस्ताक्षर में छिपा डेटा क्यों जोड़ा जाता है?',
  'Some portals reject files that are too small, for example a signature under 10 KB. A clean signature can be smaller than that even at the best quality. The app then adds a little hidden data to the file to reach the minimum. Your signature looks exactly the same.':
    'कुछ पोर्टल बहुत छोटी फाइल नहीं लेते, जैसे 10 KB से कम का हस्ताक्षर। साफ हस्ताक्षर सबसे अच्छी क्वालिटी पर भी इससे छोटा हो सकता है। तब ऐप फाइल में थोड़ा छिपा डेटा जोड़कर उसे कम से कम साइज़ तक लाता है। हस्ताक्षर बिल्कुल वैसा ही दिखता है।',
  'Which PDF mode should I choose?':
    'मुझे PDF का कौन सा तरीका चुनना चाहिए?',
  'There are three ways to make a PDF smaller. Fast Smart Mode shrinks the pictures and leaves the text alone, so try it first. Deep Compress works harder and also shrinks the fonts. It downloads about 12 MB the first time. Force Smaller turns every page into a picture. It can reach very small sizes, but small text may look blurry and you can no longer search or copy it.':
    'PDF छोटी करने के तीन तरीके हैं। Fast Smart Mode तस्वीरें छोटी करता है और अक्षरों को नहीं छूता, इसलिए पहले इसे आज़माएँ। Deep Compress ज़्यादा मेहनत करता है और फॉन्ट भी घटाता है। पहली बार यह करीब 12 MB डाउनलोड करता है। Force Smaller हर पेज को तस्वीर में बदल देता है। इससे साइज़ बहुत कम हो सकता है, पर छोटे अक्षर धुंधले दिख सकते हैं और उन्हें खोजा या कॉपी नहीं किया जा सकता।',
  'What happens to a digitally signed PDF, such as one from DigiLocker?':
    'DigiLocker जैसी डिजिटल हस्ताक्षर वाली PDF का क्या होता है?',
  'Any change to a signed PDF, including making it smaller, breaks its digital signature. The page looks the same, but it can no longer be verified as genuine. PortalReady warns you when it finds a signature. If the portal checks signatures, upload the original file.':
    'डिजिटल हस्ताक्षर वाली PDF में कोई भी बदलाव, छोटा करना भी, उसके हस्ताक्षर को अमान्य कर देता है। पेज वैसा ही दिखता है, पर उसके असली होने की जाँच नहीं हो सकती। हस्ताक्षर मिलने पर PortalReady आपको चेतावनी देता है। अगर पोर्टल हस्ताक्षर जाँचता है तो मूल फाइल ही अपलोड करें।',
  'What open-source license applies to Deep Compress (Ghostscript)?':
    'Deep Compress (Ghostscript) पर कौन सा ओपन-सोर्स लाइसेंस लागू है?',
  'Deep Compress uses Ghostscript, copyright Artifex Software, Inc., compiled to WebAssembly by the wghostscript project. Both are free software under the GNU Affero General Public License (AGPL), version 3 or later, and are included unmodified and without warranty. The engine runs only inside your browser. The licence texts and links to its source code are in the open-source licences file.{}':
    'Deep Compress में Ghostscript है (कॉपीराइट Artifex Software, Inc.), जिसे wghostscript प्रोजेक्ट ने WebAssembly में बदला है। दोनों GNU Affero General Public License (AGPL) संस्करण 3 या बाद के तहत मुफ्त सॉफ्टवेयर हैं, और यहाँ बिना बदलाव और बिना वारंटी के शामिल हैं। इंजन सिर्फ आपके ब्राउज़र में चलता है। लाइसेंस और सोर्स कोड के लिंक ओपन-सोर्स लाइसेंस फाइल में हैं। PortalReady का सोर्स कोड भी इसी लाइसेंस पर सबके लिए उपलब्ध है।',
  '{} source code': '{1} का सोर्स कोड',
  'What does 200, 300 or 600 DPI mean?':
    '200, 300 या 600 DPI का क्या मतलब है?',
  'DPI is a number saved inside the photo file that says how large it should print. Some portals, such as the PAN card sites, ask for a certain DPI. The app writes the right number into your file for you.':
    'DPI फोटो फाइल के अंदर लिखा एक नंबर है, जो बताता है कि फोटो कितनी बड़ी छपेगी। PAN कार्ड की साइट जैसे कुछ पोर्टल एक तय DPI माँगते हैं। ऐप सही नंबर आपकी फाइल में अपने आप लिख देता है।',
  'Does adding my name and date change the photo size?':
    'क्या नाम और तारीख जोड़ने से फोटो का साइज़ बदलता है?',
  'No. The photo keeps the exact size the portal asks for. Your picture moves into the upper part, and your name and date go on a white strip below it. Nothing is squashed or stretched.':
    'नहीं। फोटो का साइज़ वही रहता है जो पोर्टल माँगता है। आपकी तस्वीर ऊपर के हिस्से में आ जाती है और नीचे सफेद पट्टी पर नाम और तारीख आते हैं। कुछ भी दबता या खिंचता नहीं।',
  'Can I use iPhone HEIC photos?':
    'क्या iPhone की HEIC फोटो चलेगी?',
  'Yes. Choose the photo as it is, and the app changes it to JPG on your device. The first time, it needs the internet to download the converter.':
    'हाँ। फोटो जैसी है वैसी ही चुनें, ऐप उसे आपके डिवाइस पर ही JPG में बदल देता है। पहली बार इसका टूल डाउनलोड करने के लिए इंटरनेट चाहिए।',
  'Where does my file go on an iPhone?':
    'iPhone पर मेरी फाइल कहाँ जाती है?',
  'Download saves it in the Files app, usually in the Downloads folder. To keep a photo in the Photos app instead, tap Save to Photos or share, then Save Image.':
    'डाउनलोड करने पर फाइल Files ऐप में जाती है, अक्सर Downloads फोल्डर में। फोटो को Photos ऐप में रखने के लिए “Photos में सेव या शेयर करें” दबाएँ, फिर Save Image दबाएँ।',
  'Should I still check the official rules?':
    'क्या मुझे आधिकारिक नियम भी देखने चाहिए?',
  'Yes, always. Exam boards, banks and embassies change their photo rules from time to time. Read the latest official notice before you submit your form.':
    'हाँ, हमेशा। परीक्षा बोर्ड, बैंक और दूतावास समय-समय पर फोटो के नियम बदलते हैं। फॉर्म जमा करने से पहले ताज़ा आधिकारिक नोटिस ज़रूर पढ़ें।',
};
