// GENERATED from docs/prompt-pack.json — do not edit by hand. Regenerate when the pack changes:
//   python3 -c "import json;print('export const PACK = '+json.dumps(json.load(open('docs/prompt-pack.json')),ensure_ascii=False)+';')" > js/engines/prompt-pack-data.js
// The engine imports this module instead of fetching, so it never touches the network.
export const PACK = {
 "id": "pixexls.prompt-pack",
 "version": "1.0.0",
 "lang": "ar-en",
 "measuredAt": "2027-01-01",
 "measuredBy": "قياس مباشر على المنشور https://7oda569.github.io/pixexls/ ومزوّدي الصور المجانيين (سيرفر محمود + Pollinations). كل رقم هنا اتقاس، مش منقول.",
 "purpose": "باك برومبت واحد يشتغل على المزوّدين المجانيين اللي بيكسلز بيملكهم فعلًا. بنية القسم + القواعد + الصيغة لكل مزوّد + النِسَب. الموتور بيقرأ منه، والبيلدر بيركّبه من غير ما يخترع حاجة.",
 "providers": {
  "worker-flux": {
   "id": "worker-flux",
   "ar": "سيرفر محمود (Cloudflare Workers AI · flux-1-schnell)",
   "en": "Mahmoud's Worker (Workers AI · flux-1-schnell)",
   "priority": 1,
   "call": {
    "method": "POST",
    "url": "https://pixexls-ai-proxy.mh4033681.workers.dev/image",
    "headers": {
     "content-type": "application/json",
     "Origin": "https://7oda569.github.io"
    },
    "body": {
     "prompt": "string"
    },
    "optionalBody": {
     "model": "@cf/black-forest-labs/flux-1-schnell"
    },
    "response": {
     "image": "result.image (base64 JPEG)",
     "ms": "number",
     "model": "string"
    },
    "client": "js/engines/proxy-image.js → generateViaProxy(prompt, {model})"
   },
   "constraints": {
    "maxChars": 2048,
    "sizes": [
     [
      1024,
      1024
     ]
    ],
    "aspects": [
     "1:1"
    ],
    "negative": false,
    "seed": false,
    "steps": false,
    "widthHeight": false
   },
   "measured": {
    "ms": 1387,
    "bytes": 394221,
    "size": "1024×1024",
    "at": "2027-01-01",
    "image": "/downloads/prompt-ai/test-C-worker.jpg"
   },
   "quota": {
    "neuronsPerDay": 10000,
    "neuronsPerImage": 259,
    "imagesPerDayReal": "≈38",
    "imagesPerDayShown": 35,
    "approximate": true,
    "rpm": 30,
    "note": "العدّاد محلي على الجهاز — تقديري، والواجهة لازم تكتب «تقديري» جنبه (قرار محمود)."
   },
   "failures": {
    "quota": "خلص حد الصور المجاني النهاردة (35 صورة). بكرة يتجدّد.",
    "rateLimited": "السيرفر مسموح له ٣٠ طلب في الدقيقة — استنى دقيقة.",
    "originNotAllowed": "الطلب جاي من أصل غير مسموح.",
    "refused": "الوصف اترفض من المزوّد — غيّر الوصف.",
    "proxyError": "السيرفر رجّع خطأ — جرّب تاني."
   },
   "promptStyle": "جملة أو جملتين طبيعيين، الأهم في الأول. مفيش tags جودة (masterpiece, 8k, best quality) — مابتزودش حاجة وبتاكل من الميزانية.",
   "unusableModels": [
    {
     "id": "@cf/black-forest-labs/flux-2-klein-4b",
     "why": "اتقاس ١ يناير ٢٠٢٧: HTTP 502 · required properties at '/' are 'multipart'. موديلات FLUX 2 في قائمة السيرفر بس مش بتقبل JSON {prompt} — محتاجة multipart. متضيّعش وقت عليها غير لما الـWorker نفسه يتغيّر.",
     "alsoAffected": [
      "@cf/black-forest-labs/flux-2-klein-9b",
      "@cf/black-forest-labs/flux-2-dev"
     ]
    }
   ]
  },
  "pollinations-sana": {
   "id": "pollinations-sana",
   "ar": "Pollinations (بلا مفتاح · موديل sana)",
   "en": "Pollinations (keyless · sana)",
   "priority": 2,
   "call": {
    "method": "GET",
    "url": "https://image.pollinations.ai/prompt/{urlencoded prompt}",
    "query": {
     "width": "number",
     "height": "number",
     "seed": "integer — نفس الوصف + نفس الـseed = نفس الصورة",
     "nologo": "true — مقبول بس الشعار بيظهر برضه (اتأكد بصريًا)",
     "negative_prompt": "مقبول كـparam — أثره غير مثبت، متبنيش عليه",
     "safe": "true لو عايز فلترة أشد"
    },
    "response": "JPEG مباشر",
    "client": "js/engines/ai-engine.js → freeImageUrl() / generateImage()"
   },
   "constraints": {
    "maxChars": 900,
    "recommendedChars": 700,
    "areaMaxPx": 589824,
    "areaNote": "أقصى مساحة 768×768 = 589,824 بكسل، والنسبة بتتحفظ. طلب 1024×1024 رجّع 768×768، وطلب 768×1024 رجّع 665×886 — مقاسين اتقاسوا.",
    "aspects": [
     "1:1",
     "4:5",
     "3:4",
     "2:3",
     "9:16",
     "3:2",
     "4:3",
     "16:9",
     "21:9",
     "A4"
    ],
    "negative": false,
    "seed": true,
    "logo": true
   },
   "measured": {
    "model": "sana",
    "modelProof": "GET https://image.pollinations.ai/models → [\"sana\"] · وEXIF الصورة فيه manufacturer=sana وmodel=sana",
    "cooldownSeconds": 45,
    "limitError": "HTTP 402 FREE_LIMIT + Retry-After",
    "samples": [
     {
      "asked": "1024×1024",
      "got": "768×768",
      "bytes": 51764,
      "ms": 4090,
      "image": "/downloads/prompt-ai/test-A-768.jpg"
     },
     {
      "asked": "768×1024",
      "got": "665×886",
      "bytes": 65969,
      "ms": 3763,
      "image": "/downloads/prompt-ai/test-B-768x1024.jpg"
     }
    ]
   },
   "quota": {
    "cooldownSeconds": 45,
    "perNetwork": true,
    "note": "صورة كل ٤٥ ثانية لكل شبكة. الشعار محروق في الصورة — يعني أي صورة من هنا مش جاهزة للتسليم قبل قص الزاوية."
   },
   "failures": {
    "rateLimited": "402 FREE_LIMIT — استنى Retry-After (٤٥ ثانية).",
    "notAnImage": "الرد مش صورة.",
    "network": "مفيش اتصال."
   },
   "promptStyle": "نفس بنية السيرفر بس أقصر: ٣٥٠–٧٠٠ حرف. الوصف بيمشي في الـURL، فكل حرف زيادة = رابط أطول + التزام أضعف."
  }
 },
 "sections": [
  {
   "id": "style",
   "ar": "النوع والستايل",
   "en": "Image type & medium",
   "required": true,
   "position": 1,
   "chars": "15–60",
   "en_examples": [
    "Editorial still-life photograph",
    "Flat Swiss-style poster, screen print",
    "Clean vector illustration",
    "3D studio render, matte plastic and brushed metal",
    "Candid documentary photograph, 35mm film grain"
   ],
   "tips": "أول جملة بتحدد نوع الصورة قبل أي حاجة — بتغيّر التكوين نفسه. حدد المادة/الوسيط (photo · screen print · vector · 3D render) مش كلمة «beautiful».",
   "banned": [
    "masterpiece",
    "best quality",
    "8k",
    "ultra detailed",
    "trending on artstation"
   ]
  },
  {
   "id": "subject",
   "ar": "الموضوع",
   "en": "Subject & action",
   "required": true,
   "position": 2,
   "chars": "20–120",
   "en_examples": [
    "a single vintage film camera resting on a dark walnut desk",
    "two footballers facing each other, one in red one in white",
    "a brass pen and one sheet of textured paper"
   ],
   "tips": "الموضوع بالتفاصيل اللي بتفرقه: لون، خامة، وضع. لو أكتر من عنصر، قول علاقتهم ببعض (who faces whom, who is in focus).",
   "banned": [
    "a beautiful design",
    "something creative",
    "a nice poster"
   ]
  },
  {
   "id": "setting",
   "ar": "المكان/الخلفية",
   "en": "Setting",
   "required": false,
   "position": 3,
   "chars": "10–80",
   "en_examples": [
    "in a quiet studio with a concrete wall",
    "against a plain warm cream backdrop",
    "in a dim workshop, tools out of focus behind"
   ],
   "tips": "المكان بيغيّر المزاج أكتر من أي حاجة تانية. لو التصميم محتاج مساحة نص، المكان هو اللي بيديها.",
   "banned": [
    "on a sheet of paper with a headline",
    "on a poster with Arabic text",
    "on a screen showing text"
   ]
  },
  {
   "id": "lighting",
   "ar": "الإضاءة",
   "en": "Lighting",
   "required": true,
   "position": 4,
   "chars": "10–60",
   "en_examples": [
    "single soft window light from the left, deep shadows",
    "hard directional studio light, crisp shadow edge",
    "warm golden-hour backlight, soft rim on the edges",
    "flat even light, no shadow"
   ],
   "tips": "حدد المصدر + الاتجاه + الطبع (ناعم/حاد). الاتجاه بيتنفّذ تقريبًا مش بالحرف — اتأكد بصريًا، ومتبنيش عليه لو الاتجاه هو الفكرة كلها.",
   "banned": [
    "good lighting",
    "cinematic lighting masterpiece"
   ]
  },
  {
   "id": "camera",
   "ar": "الكاميرا/العدسة",
   "en": "Camera & lens",
   "required": false,
   "position": 5,
   "chars": "10–60",
   "en_examples": [
    "35mm lens at f2, shallow depth of field",
    "85mm portrait lens, background fully blurred",
    "macro lens, extreme close-up",
    "wide-angle 24mm, slight perspective distortion"
   ],
   "tips": "الكاميرا بتتحكم في الإحساس والعمق. سيبها فاضية في الرسومات والـvector — مالها معنى هناك.",
   "banned": [
    "shot on Hasselblad X2D 200MP",
    "award winning photography"
   ]
  },
  {
   "id": "composition",
   "ar": "التكوين",
   "en": "Composition & framing",
   "required": true,
   "position": 6,
   "chars": "15–70",
   "en_examples": [
    "subject in the left third, generous empty space on the right",
    "centred composition, symmetrical",
    "high-angle top-down flat lay",
    "extreme negative space, tiny subject in the lower third"
   ],
   "tips": "دي أهم حاجة في تصميم محتاج نص: قول فين المساحة الفاضية بالظبط (upper half · right third · bottom band). كلمات التكوين بتتنفّذ أكتر من الاتجاهات.",
   "banned": [
    "balanced composition",
    "nice layout"
   ]
  },
  {
   "id": "colors",
   "ar": "الألوان",
   "en": "Colour palette",
   "required": true,
   "position": 7,
   "chars": "10–50",
   "en_examples": [
    "warm amber and deep teal palette",
    "muted beige, olive and off-white",
    "two-colour duotone: navy and sand",
    "high-contrast black and white with one red accent"
   ],
   "tips": "٢–٣ ألوان بأساميها. البالِت من هوية محمود (أو من مرجعه) بيتكتب هنا حرفيًا — مش «ألوان حلوة».",
   "banned": [
    "vibrant colors",
    "colorful"
   ]
  },
  {
   "id": "background",
   "ar": "الخلفية",
   "en": "Background",
   "required": false,
   "position": 8,
   "chars": "10–50",
   "en_examples": [
    "plain uncluttered background",
    "seamless single-colour backdrop",
    "soft out-of-focus environment"
   ],
   "tips": "الخلفية البسيطة هي اللي بتخلي الطبقة النصية تقرا بعدين. اطلب «plain / seamless / uncluttered» — مش «no text».",
   "banned": [
    "with empty space for text written on it"
   ]
  },
  {
   "id": "negative",
   "ar": "النيجاتيف",
   "en": "Negative / exclusions",
   "required": false,
   "position": 9,
   "chars": "—",
   "en_examples": [],
   "tips": "المزوّدان المجانيين مش بينفّذوا نيجاتيف: flux-1-schnell على السيرفر مش بياخد نيجاتيف خالص (seed وsteps بيترفضوا كمان)، وPollinations بتاخد negative_prompt كـparam بس أثره غير مثبت على sana. القاعدة: اكتب الاستبعاد كطلب إيجابي جوه الوصف.",
   "banned": [
    "no text",
    "no watermark",
    "without people",
    "not blurry"
   ]
  },
  {
   "id": "aspect",
   "ar": "نسبة الأبعاد",
   "en": "Aspect ratio",
   "required": true,
   "position": 10,
   "chars": "—",
   "en_examples": [],
   "tips": "السيرفر ١:١ بس (1024×1024). Pollinations بياخد أي نسبة في حدود المساحة. النِسَب والمقاسات الجاهزة تحت في aspectTable.",
   "banned": []
  }
 ],
 "rules": [
  {
   "id": "no-text-in-image",
   "rule_ar": "مطلبش من الموديل أي نص — عربي أو إنجليزي. النص بيتحط طبقة نص في المحرر بعد كده.",
   "rule_en": "Never ask the model for text. Text is a layer in the editor.",
   "evidence": "اتقاس ١ يناير ٢٠٢٧: طلب كلمة «افتتاح» بالعربي على Pollinations رجّع خط مش مفهوم شبه الكاليجرافي، مش الكلمة. وطلب ورقة فيها مساحة عنوان رجّع ورقة مليانة سطور نص مكسّر. وعلى السيرفر، flux كتب «Nartion» على جسم الكاميرا من نفسه.",
   "images": [
    "/downloads/prompt-ai/test-D-arabic-text.jpg",
    "/downloads/prompt-ai/test-B-768x1024.jpg",
    "/downloads/prompt-ai/test-C-worker.jpg"
   ]
  },
  {
   "id": "no-documents-as-subject",
   "rule_ar": "متخليش ورقة/لافتة/شاشة/كتاب هو الموضوع — الموديل بيحشوها نص وهمي.",
   "rule_en": "Don't make paper, signs or screens the subject; ask for plain space instead.",
   "evidence": "طلب «sheet of paper … generous empty space for a headline» رجّع ورقة مكتوبة بسطور مش مفهومة."
  },
  {
   "id": "positive-exclusions",
   "rule_ar": "الاستبعاد بيتكتب كطلب إيجابي: «plain uncluttered background» بدل «no text, no watermark».",
   "rule_en": "Express exclusions positively.",
   "evidence": "flux-1-schnell على السيرفر سكيما الإدخال عنده prompt وsteps بس — مفيش نيجاتيف. وPollinations بتاخد negative_prompt كـparam بس ده مش نيجاتيف حقيقي على sana."
  },
  {
   "id": "front-load",
   "rule_ar": "أهم حاجة في أول الجملة. الترتيب مش قاعدة، بس اللي في الأول بيتنفّذ أكتر.",
   "rule_en": "Put what matters most first.",
   "evidence": "دليل Black Forest Labs الرسمي: «put first whatever matters most» — والترتيب المقترح: نوع الصورة → الموضوع → المكان → الإضاءة → الكادر."
  },
  {
   "id": "no-quality-tags",
   "rule_ar": "مفيش tags جودة (masterpiece · 8k · best quality · ultra detailed). بترمي مساحة من غير فايدة.",
   "rule_en": "No quality spam tags.",
   "evidence": "نفس الدليل: «omit quality tags such as masterpiece»."
  },
  {
   "id": "light-direction-is-a-hint",
   "rule_ar": "اتجاه الإضاءة بيتنفّذ تقريبًا. لو الاتجاه هو الفكرة، راجعه بعينك أو ظبطه في المحرر.",
   "rule_en": "Light direction is a soft hint.",
   "evidence": "نفس الوصف على المزوّدين: السيرفر حطّ النور شمال زي ما اتطلب، وPollinations حطّه يمين."
  },
  {
   "id": "length-budget",
   "rule_ar": "الوصف الفعلي ٣٥٠–٧٠٠ حرف. فوق كده الالتزام بيقل والرابط بيطول.",
   "rule_en": "350–700 chars sweet spot.",
   "evidence": "وصف ٩٠٠ حرف (فيه تكرار حشو) على Pollinations اشتغل ورجّع صورة عامة مش محددة، والوقت زاد لـ٣.٧ ثانية."
  },
  {
   "id": "logo-crop",
   "rule_ar": "أي صورة من Pollinations فيها شعار pollinations.ai محروق — لازم تتقص أو تتغطى قبل التسليم. nologo=true مش بينفّذ.",
   "rule_en": "Pollinations burns a logo; crop it before delivery.",
   "evidence": "اتأكد بصريًا في ٣ صور، رغم إرسال nologo=true.",
   "images": [
    "/downloads/prompt-ai/test-A-768.jpg",
    "/downloads/prompt-ai/test-D-arabic-text.jpg"
   ]
  },
  {
   "id": "arabic-idea-to-english",
   "rule_ar": "الفكرة بتتكتب عربي، والبرومبت بيطلع إنجليزي. الخلط بين اللغتين في نفس الوصف بيدوّش الموديل.",
   "rule_en": "Arabic idea in, English prompt out.",
   "evidence": "cinematic-prompt.js الحالي بيستبدل العربي اللي أكتر من نصه عربي بجملة إنجليزية — نفس المبدأ، بس هنا بقى قاعدة معلنة."
  },
  {
   "id": "worker-first",
   "rule_ar": "السيرفر الأول (1024×1024 · ١.٤ ثانية · بدون شعار)، وPollinations احتياطي (٧٦٨ كحد أقصى · ٤٥ ثانية بين الصور · بشعار).",
   "rule_en": "Worker first, Pollinations as fallback.",
   "evidence": "قياس ١ يناير: السيرفر 1387ms و394KB و1024²؛ Pollinations 4090ms و51KB و768²."
  }
 ],
 "exclusionsMap": [
  {
   "avoid": "no text",
   "write": "plain uncluttered background, no lettering on surfaces"
  },
  {
   "avoid": "no watermark",
   "write": "clean single-colour backdrop"
  },
  {
   "avoid": "no people",
   "write": "empty interior, furniture only"
  },
  {
   "avoid": "not blurry",
   "write": "sharp focus on the subject, crisp edge detail"
  },
  {
   "avoid": "no cartoon",
   "write": "photographic realism, natural textures and skin"
  },
  {
   "avoid": "no clutter",
   "write": "one object only, wide empty margin around it"
  }
 ],
 "aspectTable": [
  {
   "ratio": "1:1",
   "ar": "مربع",
   "worker": [
    1024,
    1024
   ],
   "pollinations": [
    768,
    768
   ],
   "use": "بوست إنستجرام · صورة بروفايل"
  },
  {
   "ratio": "4:5",
   "ar": "بورتريه",
   "worker": null,
   "pollinations": [
    686,
    858
   ],
   "use": "بوست إنستجرام طولي"
  },
  {
   "ratio": "3:4",
   "ar": "بورتريه",
   "worker": null,
   "pollinations": [
    665,
    886
   ],
   "use": "بوستر صغير · كارت"
  },
  {
   "ratio": "2:3",
   "ar": "بوستر",
   "worker": null,
   "pollinations": [
    627,
    941
   ],
   "use": "بوستر مطبوع"
  },
  {
   "ratio": "9:16",
   "ar": "ستوري",
   "worker": null,
   "pollinations": [
    576,
    1024
   ],
   "use": "ستوري · ريلز · شاشة"
  },
  {
   "ratio": "1:1.414",
   "ar": "A4",
   "worker": null,
   "pollinations": [
    645,
    912
   ],
   "use": "A4 رأسية"
  },
  {
   "ratio": "3:2",
   "ar": "أفقي",
   "worker": null,
   "pollinations": [
    941,
    627
   ],
   "use": "صورة فوتوغرافية أفقية"
  },
  {
   "ratio": "16:9",
   "ar": "عريض",
   "worker": null,
   "pollinations": [
    1024,
    576
   ],
   "use": "ثمنيل يوتيوب · بانر"
  },
  {
   "ratio": "21:9",
   "ar": "سينمائي",
   "worker": null,
   "pollinations": [
    1172,
    502
   ],
   "use": "بانر عريض · هيدر"
  }
 ],
 "presets": [
  {
   "id": "editorial",
   "ar": "إعلاني/تحريري (Editorial)",
   "when": "صورة أساسية لبوست أو غلاف، فيها مساحة لنص عربي.",
   "aspect": "4:5",
   "template": "{style}: editorial photograph, natural textures. {subject}. {setting}. Lighting: {lighting}. {camera}. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "Editorial photograph with a quiet, real feel",
    "lighting": "single soft window light from one side, deep natural shadows",
    "camera": "35mm lens at f2.8, shallow depth of field",
    "composition": "subject in the lower two thirds, generous plain space in the upper third",
    "colors": "muted earth tones with one warm accent",
    "background": "plain uncluttered background"
   },
   "notes": "ممنوع أي كلمة عن نص في الصورة. المساحة الفاضية بتتطلب بكلمات التكوين."
  },
  {
   "id": "flat-swiss",
   "ar": "سويسري مسطّح (Flat Swiss)",
   "when": "بوستر تايبوغرافي، شبكة، مساحة سلبية كبيرة.",
   "aspect": "2:3",
   "template": "{style}: flat Swiss-style graphic poster, solid colour fields, no gradients. {subject}, reduced to simple geometric shapes. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "Flat Swiss-style graphic poster, screen-print feel",
    "subject": "one bold geometric object",
    "composition": "asymmetric grid, large empty field on one side",
    "colors": "two flat colours plus off-white paper",
    "background": "solid flat colour field"
   },
   "notes": "الرسومات المسطحة بتتقن الشكل والمساحة، ومش محتاجة كاميرا."
  },
  {
   "id": "vector-poster",
   "ar": "بوستر فيكتور",
   "when": "شغل جرافيك نضيف بيتصدّر SVG/PNG بعدين.",
   "aspect": "2:3",
   "template": "{style}: clean vector illustration, flat shapes, crisp edges, limited palette. {subject}. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "Clean vector illustration with crisp edges",
    "composition": "centred emblem with wide even margin",
    "colors": "three flat colours",
    "background": "single flat colour"
   },
   "notes": "الفيكتور المولّد صورة نقطية — التصدير SVG حقيقي مش من هنا."
  },
  {
   "id": "3d-studio",
   "ar": "رندر استوديو 3D",
   "when": "منتج أو أيقونة بخامات ولمعة.",
   "aspect": "1:1",
   "template": "{style}: 3D studio render, matte and glossy materials. {subject}. {lighting}. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "3D studio render, soft plastic and brushed metal",
    "lighting": "large softbox from above, subtle rim light",
    "composition": "centred object on a seamless surface, wide margin",
    "colors": "two-tone: deep navy and warm sand",
    "background": "seamless studio backdrop"
   },
   "notes": "السيرفر بيدي 1024×1024 هنا — أنسب مزوّد للـ3D."
  },
  {
   "id": "sports-matchday",
   "ar": "ماتش/رياضي (Matchday)",
   "when": "بوستر مباراة أو إعلان رياضي — من غير أسامي أو شعارات أو نتيجة.",
   "aspect": "4:5",
   "template": "{style}: dramatic sports photograph, stadium at night. {subject}. Lighting: hard stadium floodlights from behind, strong rim light. {camera}. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "Dramatic sports photograph, night stadium",
    "subject": "two footballers facing each other, silhouetted, no team badges",
    "lighting": "hard floodlights from behind, haze and rim light",
    "camera": "telephoto 200mm, compressed background",
    "composition": "players in the lower half, open sky in the upper half for a scoreboard",
    "colors": "deep navy and stadium white with one warm accent",
    "background": "blurred floodlit stadium"
   },
   "notes": "ممنوع طلب شعارات أو أسامي أو أرقام — بتطلع مشوهة. الشعارات بتتركّب طبقات بعدين."
  },
  {
   "id": "negative-space",
   "ar": "مساحة سلبية",
   "when": "التصميم كله نص، والصورة مجرد خلفية.",
   "aspect": "16:9",
   "template": "{style}: minimalist photograph, extreme negative space. {subject}, very small in the frame. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "Minimalist photograph, quiet and empty",
    "subject": "one small object at the edge of the frame",
    "composition": "85% empty frame, subject in the bottom right corner",
    "colors": "single muted tone with one accent",
    "background": "plain seamless field"
   },
   "notes": "الخلفية الأفضل للتصاميم اللي نصها هو البطل."
  },
  {
   "id": "product-shot",
   "ar": "صورة منتج",
   "when": "منتج على خلفية نضيفة، لكتالوج أو إعلان.",
   "aspect": "1:1",
   "template": "{style}: commercial product photograph. {subject}, centred on a seamless backdrop. Lighting: {lighting}. {camera}. Colour palette: {colors}.",
   "defaults": {
    "style": "Commercial product photograph, crisp and clean",
    "lighting": "two soft lights, one from each side, soft shadow under the object",
    "camera": "85mm lens, f8, full focus",
    "colors": "product colour against a neutral off-white",
    "background": "seamless off-white backdrop"
   },
   "notes": "الشعارات على المنتج بتطلع مكسّرة — اطلب منتج مجرّد."
  },
  {
   "id": "portrait",
   "ar": "بورتريه",
   "when": "شخص أو وجه، بإضاءة طبيعية.",
   "aspect": "4:5",
   "template": "{style}: natural portrait photograph. {subject}. Lighting: {lighting}. {camera}. {composition}. Colour palette: {colors}.",
   "defaults": {
    "style": "Natural portrait photograph, honest skin texture",
    "subject": "a person in their twenties, calm expression, looking slightly off camera",
    "lighting": "soft window light from one side, gentle falloff",
    "camera": "85mm lens at f1.8, background softly blurred",
    "composition": "head and shoulders, eyes on the upper third line",
    "colors": "warm neutral tones",
    "background": "plain out-of-focus background"
   },
   "notes": "الوش بيتغير من صورة لصورة — للاتساق لازم مرجع صورة، وده مش متاح على المزوّدين المجانيين (image-to-image مش شغال)."
  }
 ],
 "promptSkeleton": {
  "order": [
   "style",
   "subject",
   "setting",
   "lighting",
   "camera",
   "composition",
   "colors",
   "background"
  ],
  "join": " · ",
  "ar": "نوع الصورة → الموضوع → المكان → الإضاءة → الكاميرا → التكوين → الألوان → الخلفية.",
  "lengthBudget": {
   "worker-flux": [
    350,
    900
   ],
   "pollinations-sana": [
    300,
    700
   ]
  }
 },
 "lint": {
  "checks": [
   {
    "id": "has-arabic",
    "test": "/[\\u0600-\\u06FF]/",
    "message_ar": "البرومبت فيه حروف عربية — الموديل بيتوه. اكتب الوصف إنجليزي وسيب العربي للنص في المحرر."
   },
   {
    "id": "negative-phrasing",
    "test": "/\\b(no|without|don't|never)\\b/i",
    "message_ar": "الاستبعاد مكتوب بصيغة سلبية — المزوّد مش بينفّذه. اكتبه كطلب إيجابي."
   },
   {
    "id": "quality-tags",
    "test": "/\\b(masterpiece|best quality|8k|ultra detailed|trending on artstation)\\b/i",
    "message_ar": "فيه tags جودة — بترمي مساحة من غير فايدة."
   },
   {
    "id": "asks-for-text",
    "test": "/\\b(with (the )?(text|word|headline|title)|reading |written on)\\b/i",
    "message_ar": "البرومبت بيطلب نص جوه الصورة — النص بيطلع مكسّر. شيله وحطه طبقة."
   },
   {
    "id": "too-long",
    "test": "length",
    "message_ar": "الوصف أطول من ميزانية المزوّد — اقصر وخلّي الأهم في الأول."
   },
   {
    "id": "too-short",
    "test": "length",
    "message_ar": "الوصف قصير — الموضوع لوحده مش كفاية. ضيف إضاءة وتكوين."
   }
  ]
 },
 "sources": [
  {
   "title": "Black Forest Labs — Building a Good Prompt (FLUX)",
   "url": "https://docs.bfl.ai/guides/prompting_unified_building",
   "usedFor": "ترتيب الأقسام، منع tags الجودة، «حط الأول اللي يهم»"
  },
  {
   "title": "Cloudflare Workers AI — flux-1-schnell",
   "url": "https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/",
   "usedFor": "prompt ≤2048 حرف، steps ≤8 افتراضي 4، مفيش نيجاتيف"
  },
  {
   "title": "Pollinations Classic API docs",
   "url": "https://image.pollinations.ai/ (APIDOCS)",
   "usedFor": "٤٥ ثانية بين الصور، حد المساحة 768×768، seed، 402 FREE_LIMIT"
  },
  {
   "title": "OpenAI — Image generation guide",
   "url": "https://platform.openai.com/docs/guides/image-generation",
   "usedFor": "مقارنة: إزاي موديلات النص-لصورة الحالية بتتعامل مع تعقيد الوصف (مش مزوّد عندنا)"
  },
  {
   "title": "Google — Gemini image generation (Nano Banana)",
   "url": "https://ai.google.dev/gemini-api/docs/image-generation",
   "usedFor": "نسبة الأبعاد كـAPI param، تحرير متعدد اللفات — كمرجع، والموديل نفسه مش متاح على الخطة المجانية"
  }
 ]
};
