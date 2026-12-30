# REQUIREMENTS — ٤٥٠ مطلب من ملف المواصفة

هذا الملف يسرد كل بنود المواصفة الأربعمائة والخمسين التي أرسلها محمود (PIXEXLS Master Development Specification)،
بحالتها الحقيقية في هذه النسخة. الحالة لا تُرفع إلا بعد اختبار موثّق — الواجهة وحدها لا تُحسب تنفيذًا.

**مفردات الحالة (حسب المواصفة):** Not Started · In Progress · Implemented · Tested · Verified · Blocked · Not Applicable

**الإجمالي (محدَّث 0.148.06 من الجدول نفسه):** **140 Verified · 7 In Progress · 303 Not Started** — من 450.
الجدول تحت هو المصدر: أي صف ليه دليل في `STATUS.md` أو `CHANGELOG.md` (نسخة + اختبار) حالته **Verified**.
البنود اللي فاضلة ومحتاجة قرار من صاحب المنتج (٤٦ بند AI بمزوّد، والقانونية) مكتوبة **Not Started** لحد ما تتنفّذ فعلًا.
التفصيل بالدليل في [`AUDIT-450.md`](./AUDIT-450.md): كل بند اتغيّرت حالته مكتوب جنبه الكود/الاختبار اللي بيثبتها،
وكل بند جزئي مكتوب فيه الناقص بالتحديد. الأرقام القديمة (٦٧/٦/٣٧٧) كانت من نسخة أقدم قبل موجة الشغل الأخيرة.

> المراحل ١ و٢ (بأجزائها) و٣ وبداية ٤ هي ما تم تسليمه فعلًا. كل بند آخر مذكور هنا كخطة، وليس كوعد.

## الأساس الإبداعي (1–63)

| # | البند | الحالة |
|---|---|---|
| 1 | تحليل التصميم وفهم مكوناته | Verified |
| 2 | اكتشاف العناصر والطبقات | Verified |
| 3 | تحليل الألوان والإضاءة | Verified |
| 4 | تحليل الريفيرنس | Verified |
| 5 | محرك Raster | Verified |
| 6 | محرك Vector | Verified |
| 7 | محرك Typography | Verified |
| 8 | محرك الألوان | Verified |
| 9 | محرك التأثيرات | Verified |
| 10 | أدوات الفرشاة | Verified |
| 11 | أدوات الممحاة | Verified |
| 12 | أدوات التحديد | Verified |
| 13 | عزل الخلفية | Verified |
| 14 | الأقنعة Masks | Verified |
| 15 | إدارة الطبقات | Verified |
| 16 | تحرير النصوص | Verified |
| 17 | معالجة الإضاءة والألوان | Verified |
| 18 | إزالة العناصر | Not Started |
| 19 | إضافة العناصر | Not Started |
| 20 | تعديل أجزاء محددة | Verified |
| 21 | دعم Smart Objects | Verified |
| 22 | سجل التراجع والإعادة | Verified |
| 23 | تنفيذ سلسلة أوامر | In Progress |
| 24 | اقتراح تحسينات | Verified |
| 25 | مراجعة النتائج | Verified |
| 26 | دعم العربية والإنجليزية | Verified |
| 27 | إدارة المشاريع | Verified |
| 28 | الحفظ التلقائي | Verified |
| 29 | سجل التعديلات | Verified |
| 30 | استرجاع الإصدارات | Verified |
| 31 | استيراد الملفات | Verified |
| 32 | تصدير PSD | Verified |
| 33 | تصدير PNG | Verified |
| 34 | تصدير JPG | Verified |
| 35 | تصدير SVG | Verified |
| 36 | تصدير PDF | Verified |
| 37 | محرك الإضافات | Not Started |
| 38 | تكامل GitHub | Not Started |
| 39 | تكامل APIs | Not Started |
| 40 | تعدد نماذج الذكاء الاصطناعي | Verified |
| 41 | وكيل التصميم | In Progress |
| 42 | وكيل الألوان | Not Started |
| 43 | وكيل تحرير الصور | Not Started |
| 44 | وكيل التحليل | Verified |
| 45 | وكيل مراجعة الجودة | Not Started |
| 46 | اكتشاف المكتبات المناسبة | Not Started |
| 47 | اختبار الإضافات | Not Started |
| 48 | بناء الأدوات من داخل البرنامج | Not Started |
| 49 | نظام Smart Layout | Verified |
| 50 | Auto Alignment | Verified |
| 51 | Smart Guides | Verified |
| 52 | Grid System | Verified |
| 53 | Responsive Design | Verified |
| 54 | Design Tokens | Verified |
| 55 | إزالة التشويش | Verified |
| 56 | تحسين دقة الصور | Verified |
| 57 | استعادة الصور القديمة | Not Started |
| 58 | تصحيح الألوان | Not Started |
| 59 | معالجة RAW | Not Started |
| 60 | HDR | Not Started |
| 61 | تصحيح المنظور | Verified |
| 62 | معالجة الانعكاسات | Not Started |
| 63 | نظام اختبار قدرات الأدوات | Not Started |

## محركات التصميم والهندسة (64–120)

| # | البند | الحالة |
|---|---|---|
| 64 | Compositing Engine | Not Started |
| 65 | RAW Engine | Not Started |
| 66 | Scientific Image Engine | Not Started |
| 67 | Chart Engine | Verified |
| 68 | Document Design Engine | Verified |
| 69 | Print Design Engine | Verified |
| 70 | Logo Design Engine | Verified |
| 71 | Product Design Engine | Verified |
| 72 | Web Design Engine | Verified |
| 73 | App Design Engine | Verified |
| 74 | Technical Drawing Engine | Verified |
| 75 | 3D Modeling Engine | Not Started |
| 76 | Materials and Lighting Engine | Not Started |
| 77 | Animation Engine | Verified |
| 78 | Video Editing Engine | Not Started |
| 79 | Audio Engine | Not Started |
| 80 | Visual Effects Engine | In Progress |
| 81 | AI Orchestrator | Verified |
| 82 | AI Vision | Not Started |
| 83 | AI Design Reasoning | Not Started |
| 84 | AI Image Editing | Not Started |
| 85 | AI Vector Generation | Not Started |
| 86 | AI Typography | Not Started |
| 87 | AI Color Intelligence | Not Started |
| 88 | AI Layout Intelligence | In Progress |
| 89 | AI Reference Interpreter | Not Started |
| 90 | AI Style Consistency | Not Started |
| 91 | AI Quality Inspector | Not Started |
| 92 | AI Design Critic | Not Started |
| 93 | AI Workflow Builder | Not Started |
| 94 | AI Model Router | Verified |
| 95 | AI Model Evaluation | Not Started |
| 96 | AI Local Inference | Not Started |
| 97 | AI Knowledge Retrieval | Not Started |
| 98 | AI Memory Management | Not Started |
| 99 | AI Agent Collaboration | Not Started |
| 100 | AI Human Approval | Verified |
| 101 | Advanced Brush Engine | Verified |
| 102 | Advanced Selection Engine | Verified |
| 103 | Advanced Masking | Verified |
| 104 | Advanced Layer System | Verified |
| 105 | Color Adjustment System | Verified |
| 106 | Filter Engine | Verified |
| 107 | Advanced Typography System | Verified |
| 108 | Guides and Alignment | Verified |
| 109 | Vector Shape Engine | Verified |
| 110 | Advanced Color Management | In Progress |
| 111 | Universal Document Engine | Verified |
| 112 | Rendering Architecture | Verified |
| 113 | GPU Compute | Not Started |
| 114 | Memory Architecture | Not Started |
| 115 | Task Scheduler | Not Started |
| 116 | Background Processing | Verified |
| 117 | Caching Architecture | Verified |
| 118 | File Format Engine | Not Started |
| 119 | Interoperability Layer | Not Started |
| 120 | Plugin Runtime | Not Started |

## إدارة الملفات والأمان وتجربة المستخدم (121–160)

| # | البند | الحالة |
|---|---|---|
| 121 | Version History | Verified |
| 122 | Crash Recovery | Verified |
| 123 | Security Sandbox | Not Started |
| 124 | Privacy Management | Not Started |
| 125 | License Tracking | Not Started |
| 126 | Compatibility System | Not Started |
| 127 | Accessibility System | Verified |
| 128 | Performance Monitoring | Not Started |
| 129 | Automated Testing | Not Started |
| 130 | Crash Monitoring | Not Started |
| 131 | Developer SDK | Not Started |
| 132 | Public API | Not Started |
| 133 | Plugin Marketplace | Not Started |
| 134 | Template Marketplace | Verified |
| 135 | Asset Marketplace | Not Started |
| 136 | Workflow Marketplace | Not Started |
| 137 | Developer Console | Not Started |
| 138 | Plugin Testing Lab | Not Started |
| 139 | Dependency Manager | Not Started |
| 140 | Compatibility Registry | Not Started |
| 141 | Update Manager | Not Started |
| 142 | Migration System | Verified |
| 143 | Documentation Center | Not Started |
| 144 | Localization System | Verified |
| 145 | Community Hub | Not Started |
| 146 | Workspace Customization | Verified |
| 147 | Multi-window Interface | Not Started |
| 148 | Dockable Panels | Not Started |
| 149 | Command Palette | Verified |
| 150 | Keyboard Shortcut Editor | Verified |
| 151 | Contextual Tool Suggestions | Verified |
| 152 | Interactive Tutorials | Not Started |
| 153 | Beginner Mode | Verified |
| 154 | Professional Mode | Verified |
| 155 | Workspace Profiles | Verified |
| 156 | History Panel | Not Started |
| 157 | Multi-document Workspace | Verified |
| 158 | Comparison View | Verified |
| 159 | Preview System | Verified |
| 160 | UI Themes | Verified |

**بند ١٤٤ — قرار مكتوب (٣٠ ديسمبر ٢٠٢٦):**
- **الفرنسية مستبعدة بقرار، مش ناقصة.** السبب: المستخدم عربي (مصر)، والقيمة العملية للفرنسية عنده **صفر**؛ والأسوأ إن ترجمة سريعة غلط أسوأ من نص إنجليزي سليم. `coverage()` الحالي: العربية **٦٢٩/٦٢٩** · الإنجليزية **٦٢٩/٦٢٩** · الفرنسية **١٩٠/٦٢٩ = ٣٠٪** ومعلّمة `available: false` (مش ظاهرة في القائمة) — فاللي بيشوفه المستخدم كامل بلغته.
- **اللي كان ناقص فعلًا هو النص اللي بره جدول الترجمة**: ٤,٤٢٣ نص عربي خارج التعليقات، منهم **٢,١٣٨** موقع أصلاً ثنائي اللغة بـ`L(عربي, English)` · **٢٨** نص عربي في موضع عرض بدون نسخة إنجليزية · و**٢** توست بمفتاح مش موجود في الجدول (`templatesLoaded` · `noDoc`) كان بيطلع للمستخدم **كلمة إنجليزية خام** و`coverage()` مكانش شايفها. الاتنين اتصلحوا، و`e2e348` بقى يمنع رجوعهم.

## الإدارة والنشر والقدرات المستقبلية (161–200)

| # | البند | الحالة |
|---|---|---|
| 161 | User Accounts | Not Started |
| 162 | Cloud Sync | Not Started |
| 163 | Team Management | Not Started |
| 164 | Role Permissions | Not Started |
| 165 | Project Sharing | Not Started |
| 166 | Client Review System | Not Started |
| 167 | Feedback Management | Not Started |
| 168 | Usage Analytics | Not Started |
| 169 | Subscription Management | Not Started |
| 170 | License Activation | Not Started |
| 171 | Billing Integration | Not Started |
| 172 | Service Status Dashboard | Not Started |
| 173 | Support Center | Not Started |
| 174 | Account Recovery | Not Started |
| 175 | Admin Dashboard | Not Started |
| 176 | Web Application | Verified |
| 177 | Desktop Application | Not Started |
| 178 | Android Application | Not Started |
| 179 | Responsive Interface | Verified |
| 180 | Offline Mode | Not Started |
| 181 | Cloud Infrastructure | Not Started |
| 182 | Database Architecture | Not Started |
| 183 | Object Storage | Not Started |
| 184 | CDN | Not Started |
| 185 | Queue Infrastructure | Not Started |
| 186 | Monitoring Infrastructure | Not Started |
| 187 | CI/CD | Not Started |
| 188 | Automated Deployment | Not Started |
| 189 | Rollback Deployment | Not Started |
| 190 | Disaster Recovery | Not Started |
| 191 | Generative Design | Not Started |
| 192 | Parametric Design | Not Started |
| 193 | Procedural Design | Not Started |
| 194 | Real-time Collaboration | Not Started |
| 195 | Spatial Design | Not Started |
| 196 | AR Preview | Not Started |
| 197 | VR Workspace | Not Started |
| 198 | 3D-to-2D Conversion | Not Started |
| 199 | Intelligent Asset Generation | Not Started |
| 200 | Autonomous Creative Workflows | Not Started |

## هندسة النظام والمعرفة والحوكمة (201–265)

| # | البند | الحالة |
|---|---|---|
| 201 | Event Bus | Not Started |
| 202 | State Management | Not Started |
| 203 | Command Architecture | Verified |
| 204 | Dependency Graph | Verified |
| 205 | Resource Registry | Verified |
| 206 | Schema Validation | Not Started |
| 207 | Plugin API Versioning | Not Started |
| 208 | Feature Flags | Not Started |
| 209 | Configuration Engine | Not Started |
| 210 | Telemetry Controls | Not Started |
| 211 | International Text Engine | Verified |
| 212 | Font Rendering Engine | Not Started |
| 213 | Image Color Pipeline | Not Started |
| 214 | Precision Geometry | Not Started |
| 215 | Document Serialization | Verified |
| 216 | Import Validation | Verified |
| 217 | Export Validation | Verified |
| 218 | Background Autosave | Verified |
| 219 | Distributed Processing | Not Started |
| 220 | Resource Quotas | Not Started |
| 221 | Supply Chain Security | Not Started |
| 222 | Software Bill of Materials | Not Started |
| 223 | Vulnerability Management | Not Started |
| 224 | Secrets Management | Not Started |
| 225 | Backup Verification | Not Started |
| 226 | Data Integrity | Not Started |
| 227 | Audit Trail | Not Started |
| 228 | Policy Engine | Not Started |
| 229 | Abuse Prevention | Not Started |
| 230 | Disaster Recovery Testing | Not Started |
| 231 | Golden Image Testing | Not Started |
| 232 | Rendering Determinism | Not Started |
| 233 | Cross-Engine Testing | Not Started |
| 234 | File Round-trip Testing | Not Started |
| 235 | Accessibility Testing | Not Started |
| 236 | Localization Testing | Not Started |
| 237 | Large Project Testing | Not Started |
| 238 | Long Session Testing | Not Started |
| 239 | GPU Compatibility Testing | Not Started |
| 240 | AI Output Evaluation | Not Started |
| 241 | Design Knowledge Graph | Not Started |
| 242 | Asset Semantic Search | Verified |
| 243 | Visual Similarity Search | Verified |
| 244 | Design Pattern Library | Verified |
| 245 | Workflow Recommendation | Not Started |
| 246 | Context-aware Help | Not Started |
| 247 | Project Knowledge Index | Verified |
| 248 | Reference Collections | Verified |
| 249 | Design Decision History | Verified |
| 250 | Knowledge Versioning | Verified |
| 251 | Product Requirements | Verified |
| 252 | Technical Architecture | Not Started |
| 253 | Data Architecture | Not Started |
| 254 | Threat Modeling | Not Started |
| 255 | Cost Modeling | Not Started |
| 256 | Capacity Planning | Not Started |
| 257 | Performance Budgets | Verified |
| 258 | Release Management | Not Started |
| 259 | Beta Testing | Not Started |
| 260 | User Acceptance Testing | Not Started |
| 261 | Product Documentation | Verified |
| 262 | Developer Documentation | Verified |
| 263 | Support Operations | Not Started |
| 264 | Feedback Loop | Not Started |
| 265 | Product Roadmap | Verified |

## النضج الهندسي والذكاء الاصطناعي (266–310)

| # | البند | الحالة |
|---|---|---|
| 266 | Architecture Decision Records | Verified |
| 267 | Modular Architecture | Not Started |
| 268 | Domain-Driven Design | Not Started |
| 269 | Clean Architecture | Not Started |
| 270 | API Contracts | Verified |
| 271 | Backward Compatibility | Verified |
| 272 | Database Migrations | Not Started |
| 273 | Data Versioning | Verified |
| 274 | Error Boundaries | Verified |
| 275 | Graceful Degradation | Verified |
| 276 | Project File Specification | Verified |
| 277 | Asset Referencing | Not Started |
| 278 | Embedded Assets | Not Started |
| 279 | Linked Assets | Not Started |
| 280 | Missing Asset Recovery | Verified |
| 281 | File Locking | Verified |
| 282 | Concurrent Editing | Not Started |
| 283 | Large File Streaming | Not Started |
| 284 | File Format Detection | Verified |
| 285 | Project Integrity Validation | Verified |
| 286 | Transactional Editing | Not Started |
| 287 | Non-destructive Pipeline | Verified |
| 288 | Edit Dependency Tracking | Not Started |
| 289 | Selective Re-rendering | Verified |
| 290 | Preview Rendering | Not Started |
| 291 | Precision Controls | Not Started |
| 292 | Multi-selection | Not Started |
| 293 | Smart Object Linking | Verified |
| 294 | Reusable Components | Not Started |
| 295 | Cross-document Copying | Not Started |
| 296 | Prompt Versioning | Verified |
| 297 | AI Task Queue | Not Started |
| 298 | AI Cost Control | Not Started |
| 299 | Token Budget Management | Not Started |
| 300 | Model Failure Recovery | Verified |
| 301 | AI Result Provenance | Verified |
| 302 | Human-in-the-loop | Verified |
| 303 | AI Quality Thresholds | Not Started |
| 304 | Hallucination Detection | Not Started |
| 305 | AI Evaluation Dataset | Not Started |
| 306 | Model Capability Registry | Verified |
| 307 | Prompt Injection Protection | Verified |
| 308 | AI Permission Boundaries | Verified |
| 309 | AI Audit Logs | Verified |
| 310 | AI Fallback Strategy | Verified |

## التشغيل والأمان وتجربة المستخدم (311–350)

| # | البند | الحالة |
|---|---|---|
| 311 | Environment Separation | Not Started |
| 312 | Infrastructure as Code | Not Started |
| 313 | Secrets Rotation | Not Started |
| 314 | Database Backups | Not Started |
| 315 | Storage Lifecycle | Not Started |
| 316 | CDN Configuration | Not Started |
| 317 | Rate Limiting | Not Started |
| 318 | Load Balancing | Not Started |
| 319 | Autoscaling | Not Started |
| 320 | Service Health Checks | Not Started |
| 321 | Distributed Tracing | Not Started |
| 322 | Log Aggregation | Not Started |
| 323 | Alert Management | Not Started |
| 324 | Service Level Objectives | Not Started |
| 325 | Incident Response | Not Started |
| 326 | Authentication Security | Not Started |
| 327 | Multi-factor Authentication | Not Started |
| 328 | Session Management | Not Started |
| 329 | Access Control | Not Started |
| 330 | Encryption at Rest | Not Started |
| 331 | Encryption in Transit | Not Started |
| 332 | Content Security Policy | Verified |
| 333 | Cross-Site Scripting Protection | Not Started |
| 334 | CSRF Protection | Not Started |
| 335 | SQL Injection Protection | Not Started |
| 336 | Upload Security | Verified |
| 337 | Malware Scanning | Not Started |
| 338 | Dependency Security | Not Started |
| 339 | Penetration Testing | Not Started |
| 340 | Privacy Compliance | Not Started |
| 341 | First-run Experience | Verified |
| 342 | Onboarding System | Not Started |
| 343 | Empty States | Verified |
| 344 | Loading States | Verified |
| 345 | Failure States | Verified |
| 346 | Offline Indicators | Verified |
| 347 | Network Recovery | Verified |
| 348 | Accessibility Audit | Not Started |
| 349 | UX Usability Testing | Not Started |
| 350 | Design Consistency Audit | Verified |

## اختبارات ما قبل الإطلاق (351–380)

| # | البند | الحالة |
|---|---|---|
| 351 | Functional Testing | Not Started |
| 352 | Unit Testing | Verified |
| 353 | Integration Testing | Not Started |
| 354 | End-to-End Testing | Verified |
| 355 | Visual Regression Testing | Not Started |
| 356 | Performance Testing | Not Started |
| 357 | Stress Testing | Not Started |
| 358 | Soak Testing | Not Started |
| 359 | Memory Leak Testing | Not Started |
| 360 | GPU Testing | Not Started |
| 361 | Browser Testing | Not Started |
| 362 | Device Testing | Not Started |
| 363 | Import Testing | Verified |
| 364 | Export Testing | Verified |
| 365 | Recovery Testing | Not Started |
| 366 | Backup Restore Testing | Not Started |
| 367 | Security Testing | Not Started |
| 368 | Privacy Testing | Not Started |
| 369 | Accessibility Testing | Not Started |
| 370 | Localization Testing | Not Started |
| 371 | RTL Testing | Verified |
| 372 | File Compatibility Testing | Not Started |
| 373 | Plugin Compatibility Testing | Not Started |
| 374 | API Testing | Not Started |
| 375 | AI Quality Testing | Not Started |
| 376 | AI Safety Testing | Not Started |
| 377 | Cost Testing | Not Started |
| 378 | Upgrade Testing | Not Started |
| 379 | Rollback Testing | Not Started |
| 380 | User Acceptance Testing | Not Started |

## الإطلاق الرسمي (381–400)

| # | البند | الحالة |
|---|---|---|
| 381 | Release Candidate | Not Started |
| 382 | Feature Freeze | Not Started |
| 383 | Critical Bug Review | Not Started |
| 384 | License Review | Not Started |
| 385 | Privacy Policy | Not Started |
| 386 | Terms of Service | Not Started |
| 387 | Content Policy | Not Started |
| 388 | Product Website | Verified |
| 389 | User Guide | Verified |
| 390 | Help Center | Verified |
| 391 | Issue Reporting | Verified |
| 392 | Technical Support | Not Started |
| 393 | Gradual Rollout | Not Started |
| 394 | Closed Beta | Not Started |
| 395 | User Feedback Collection | Not Started |
| 396 | Beta Bug Fixes | Not Started |
| 397 | Public Beta | Not Started |
| 398 | Stability Review | Not Started |
| 399 | Final Release Approval | Not Started |
| 400 | Official Launch | Not Started |

## ما بعد الإطلاق (401–430)

| # | البند | الحالة |
|---|---|---|
| 401 | Release Monitoring | Not Started |
| 402 | Crash Analytics | Not Started |
| 403 | User Feedback Analysis | Not Started |
| 404 | Bug Triage | Not Started |
| 405 | Hotfix Pipeline | Not Started |
| 406 | Security Patch Management | Not Started |
| 407 | Update Notifications | Verified |
| 408 | Feature Adoption Analytics | Not Started |
| 409 | Performance Regression Monitoring | Not Started |
| 410 | Cost Monitoring | Not Started |
| 411 | Capacity Forecasting | Not Started |
| 412 | Support Ticket Management | Not Started |
| 413 | Knowledge Base Updates | Verified |
| 414 | Community Moderation | Not Started |
| 415 | Plugin Review Operations | Not Started |
| 416 | Marketplace Moderation | Not Started |
| 417 | License Auditing | Not Started |
| 418 | Disaster Recovery Drills | Not Started |
| 419 | Business Continuity Planning | Not Started |
| 420 | Product Health Reviews | Not Started |
| 421 | Roadmap Reviews | Not Started |
| 422 | Deprecation Management | Not Started |
| 423 | API Lifecycle Management | Not Started |
| 424 | Database Maintenance | Not Started |
| 425 | Storage Optimization | Not Started |
| 426 | AI Model Updates | Not Started |
| 427 | Model Retirement | Not Started |
| 428 | Compatibility Updates | Not Started |
| 429 | Documentation Maintenance | Not Started |
| 430 | Continuous Improvement | Not Started |

## الإدارة والاستدامة (431–450)

| # | البند | الحالة |
|---|---|---|
| 431 | Product Strategy | Not Started |
| 432 | Competitive Analysis | Not Started |
| 433 | Feature Prioritization | Not Started |
| 434 | User Research | Not Started |
| 435 | Product Analytics | Not Started |
| 436 | Market Localization | Not Started |
| 437 | Pricing Strategy | Not Started |
| 438 | Cost Optimization | Not Started |
| 439 | Vendor Management | Not Started |
| 440 | Third-party Risk Management | Not Started |
| 441 | Legal Review | Not Started |
| 442 | Trademark Management | Not Started |
| 443 | Open-source Compliance | Verified |
| 444 | Accessibility Maintenance | Not Started |
| 445 | Sustainability Planning | Not Started |
| 446 | Team Knowledge Transfer | Not Started |
| 447 | Developer Onboarding | Not Started |
| 448 | Internal Engineering Standards | Not Started |
| 449 | Technical Debt Management | Not Started |
| 450 | Long-term Product Governance | Not Started |

## البنود المنفَّذة فعلًا (تفصيل)

| # | البند | ما تم تنفيذه | الملفات | الاختبار |
|---|---|---|---|---|
| 5 | محرك Raster | محرك Raster حقيقي على Canvas: طبقات رسم تُعاد من قائمة عمليات | `engines/paint-engine.js, engines/render-engine.js` | e2e: brush/eraser pixels |
| 6 | محرك Vector: مسارات بعُقد ومنحنيات + تحويل تحديد↔مسار + سحب العُقد + إضافة/حذف/إغلاق | engines/path-engine.js, core/store.js, ui/shell.js | `e2e37/e2e38/e2e39` |
| 7 | محرك Typography: نص عربي/إنجليزي RTL، خطوط، أحجام، محاذاة أفقية ورأسية، تباعد أسطر وتباعد حروف، ونص غني (Bold/Italic/لون/حجم لجزء من النص) | engines/text-engine.js, ui/sheets/text-sheet.js | `e2e: نص عربي · e2e6: نص غني · e2e21: تباعد ومحاذاة رأسية` |
| 8 | محرك الألوان | محرك ألوان: سطوع/تباين/تشبع/Hue/Levels/Curves على مستوى البكسل | `engines/color-engine.js` | e2e2: levels + curves change pixels |
| 9 | محرك التأثيرات | محرك التأثيرات: بلور/شارب/توهج/حبيبات/فينييت على أي طبقة | `engines/filter-engine.js` | e2e3: blur changes pixels |
| 10 | أدوات الفرشاة | فرشاة بحجم وصلابة وشفافية ولون | `engines/paint-engine.js, ui/canvas-view.js` | e2e: brush stroke |
| 11 | أدوات الممحاة | ممحاة حقيقية (destination-out) | `engines/paint-engine.js` | e2e2: eraser clears pixels |
| 12 | أدوات التحديد | تحديد مستطيل وحر (lasso) وقص الرسم على التحديد | `engines/selection-engine.js` | e2e: clipped stroke, lasso path |
| 13 | عزل الخلفية | عزل الخلفية داخل المتصفح: تحديد باللون من نقطة أو من الحواف + نعومة | `engines/bg-remove-engine.js` | e2e3: corner 255→40, subject kept |
| 14 | الأقنعة Masks | الأقنعة: ماسك لكل طبقة يُرسم بالفرشاة/الممحاة، عكس وتصفير وحذف | `engines/mask-engine.js, ui/sheets/mask-sheet.js` | e2e3: hides only painted area + invert |
| 15 | إدارة الطبقات | إدارة طبقات: إضافة/حذف/نسخ/ترتيب بالسحب/إخفاء/قفل/شفافية/بلند | `engines/layer-engine.js, ui/sheets/layers-sheet.js` | e2e/e2e2: layer panel + drag reorder |
| 16 | تحرير النصوص | تحرير نصوص عربي RTL بخطوط عربية مع محاذاة واتجاه | `engines/text-engine.js, ui/sheets/text-sheet.js` | e2e: Arabic text layer + glyph pixels |
| 17 | معالجة الإضاءة والألوان | معالجة الإضاءة والألوان (تعديلات غير مُدمِّرة على أي طبقة) | `engines/color-engine.js` | e2e2: levels on a text layer |
| 21 | دعم Smart Objects | Smart Objects: مصدر محفوظ، نسخ مترابطة، استبدال يحدّث الكل، وإعادة ضبط التحويل | `engines/smart-object-engine.js, ui/sheets/layers-sheet.js` | e2e7: 7 فحوص |
| 22 | سجل التراجع والإعادة | سجل تراجع وإعادة ٦٠ خطوة على كل عملية | `core/history.js` | e2e: undo/redo of a stroke |
| 26 | دعم العربية والإنجليزية | دعم العربية والإنجليزية مع RTL كامل | `core/i18n.js` | e2e: language toggle |
| 27 | إدارة المشاريع | إدارة المشاريع: قائمة مشاريع محفوظة وفتح وحذف | `engines/storage-engine.js, ui/sheets/projects-sheet.js` | e2e2: autosave list |
| 28 | الحفظ التلقائي | حفظ تلقائي بعد كل تعديل (debounce) | `engines/storage-engine.js` | e2e2: saved state after idle |
| 29 | سجل التعديلات: سجل خطوة-بخطوة لكل عملية (اسم عربي + وقت + تكرار) جوه شيت الإصدارات، جانب نسخ الإصدارات الكاملة | core/store.js (stepLog), ui/sheets/versions-sheet.js | `e2e47` |
| 30 | استرجاع الإصدارات: استرجاع أي نسخة محفوظة بضغطة واحدة | ui/sheets/versions-sheet.js | `e2e15: استرجاع نسخة قديمة` |
| 31 | استيراد الملفات | استيراد PNG/JPG/WEBP من الموبايل كطبقة | `ui/app-ui.js (handleImport)` | e2e2: image import |
| 32 | تصدير PSD | تصدير PSD حقيقي بطبقاته (8-bit RGB + RLE + أسماء عربية unicode) | `engines/psd-writer.js` | e2e4 + فحص بنية Python: 3 طبقات، قنوات -1..2 |
| 33 | تصدير PNG | تصدير PNG | `engines/export-engine.js` | e2e: PNG bytes |
| 34 | تصدير JPG | تصدير JPG بجودة قابلة للضبط | `engines/export-engine.js` | e2e: JPG bytes |
| 35 | تصدير SVG | تصدير SVG: أشكال متجهة ونص حقيقي وصور مضمّنة | `engines/svg-writer.js` | e2e4: parse + render في Chrome |
| 36 | تصدير PDF | تصدير PDF صفحة واحدة للطباعة | `engines/pdf-writer.js` | e2e4 + pdfinfo/pdftoppm: صفحة 1080×1080 غير فارغة |
| 52 | Grid System: شبكة اختيارية بمقاس متغيّر + محاذاة للشبكة عند التحريك، والشبكة على طبقة العرض فقط فمش بتطلع في التصدير | ui/canvas-view.js (overlay), core/store.js (grid) | `e2e22: ١٠ فحوص` |
| 55 | إزالة التشويش | إزالة التشويش: فلتر median ٣×٣ (بمرورين عند الشدة العالية) | `engines/filter-engine.js` | e2e11: sd 74 → 30 |
| 56 | تحسين دقة الصور | تحسين دقة الصور: وضوح محلي (Clarity / unsharp واسع) | `engines/filter-engine.js` | e2e11: sd 30 → 54 |
| 61 | تصحيح المنظور | تصحيح المنظور: سحب ٤ أركان + homography + إعادة عيّنة bilinear (بدون سيرفر) | `engines/perspective-engine.js, ui/sheets/perspective-sheet.js` | e2e13: ٨ فحوص + بكسل أحمر في الأركان |
| 77 | Animation Engine: إطارات (إضافة/تكرار/حذف/ترتيب/تشغيل) + انتقال بمنحنيات توقيت وخصائص متعددة لكل طبقة + تصدير WebM حقيقي من الإطارات (من غير صوت، وMP4 لسه) | core/store.js (frames/tween), engines/video-engine.js | `e2e50, e2e54, e2e55, e2e56` |
| 102 | Advanced Selection Engine | Advanced Selection Engine: تحديد جديد/إضافة/طرح مع قص الرسم (even-odd) | `engines/selection-engine.js` | e2e10: ثقب مطروح + منطقة مضافة |
| 103 | Advanced Masking | Advanced Masking: ماسك قابل لإعادة البناء + ماسك من صورة (إزالة الخلفية) | `engines/mask-engine.js` | e2e3: mask ops survive reload |
| 104 | Advanced Layer System | Advanced Layer System: دمج لأسفل + تسطيح الكل مع الحفاظ على الشكل والتراجع | `core/store.js, ui/sheets/layers-sheet.js` | e2e14: ٨ فحوص |
| 105 | Color Adjustment System | Color Adjustment System: سطوع/تباين/تشبع/Hue/Levels/Curves | `engines/color-engine.js, ui/sheets/adjust-sheet.js` | e2e2: pixel diff |
| 106 | Filter Engine | Filter Engine: خمسة فلاتر حقيقية على مستوى البكسل مع كاش | `engines/filter-engine.js` | e2e3: filters change render |
| 107 | Advanced Typography System | Advanced Typography: تنسيق جزء من النص (عريض/مائل/لون/حجم) مع لفّ أسطر عربي/إنجليزي | `engines/text-engine.js, ui/sheets/text-sheet.js` | e2e6: runs + بكسلات ملوّنة |
| 108 | Guides and Alignment (جزء): شبكة + محاذاة للشبكة + محاذاة/توزيع الطبقات — الأدلة الحرة (guides) بقت موجودة: إضافة/حذف/مسح + لزق الطبقات عليها + حفظها مع المستند (e2e203) | ui/canvas-view.js, ui/sheets/layers-sheet.js | `e2e20 + e2e22` |
| 109 | Vector Shape Engine | Vector Shape Engine: محرر مسارات بالقلم (نقط + مقابض بيزيه) وتحرير النقط وتصدير path | `engines/path-engine.js, ui/canvas-view.js` | e2e5: ٣ نقط، انحناء، سحب نقطة، إغلاق، SVG path |
| 111 | Universal Document Engine | Universal Document Engine (نسخة الويب): مستند JSON موحّد | `engines/document-engine.js` | unit: validate/serialize round-trip |
| 112 | Rendering Architecture | Rendering Architecture: تركيب الطبقات بالتحويلات والبلند | `engines/render-engine.js` | e2e: composite reads |
| 117 | Caching Architecture: كاش لكل طبقة (رسم + لون + نص + شكل + مسار) بمفتاح إصدار، وبيتبطّل لما المحتوى يتغيّر | engines/color-engine.js, engines/text-engine.js, engines/shape-engine.js, engines/path-engine.js | `e2e48` |
| 121 | Version History: نسخ كاملة من المشروع تتحفظ في المتصفح وترجع لها في أي وقت (اسم + تاريخ + استرجاع + حذف) | engines/storage-engine.js (versions), ui/sheets/versions-sheet.js | `e2e15: ١٣ فحص` |
| 122 | Crash Recovery: بانر استرجاع بعد إغلاق غير نظيف — استرجاع النسخة أو بداية جديدة | js/main.js (boot), css/app.css | `e2e45: بانر + استرجاع + بداية جديدة` |
| 134 | Template Marketplace | Template Marketplace (نسخة محلية): ٤ قوالب جاهزة بطبقات حقيقية قابلة للتعديل | `engines/templates.js, ui/sheets/templates-sheet.js` | e2e12: ٩ فحوص |
| 149 | Command Palette: Ctrl/Cmd + K بيفتح لوحة أوامر بفلترة حية و↑↓/Enter/Esc، وكل صف فيها مربوط بأكشن حقيقي (٦٩ أمر) | ui/shell.js (openPalette) | `e2e57` |
| 150 | Keyboard Shortcut Editor: تغيير أي اختصار من الشيت، حفظه محليًا، تفعيل فوري، ورجوع للافتراضي (مزامنة بين الأجهزة لسه) | core/shortcuts.js, ui/sheets/shortcuts-sheet.js | `e2e58` |
| 151 | Contextual Tool Suggestions: شريط «مقترح» بيتغيّر حسب الأداة والتحديد وكل اقتراح بينفّذ فعل حقيقي (قواعد من حالة التطبيق، مفيش موديل AI) | ui/suggestions.js, ui/app-ui.js | `e2e59` |
| 176 | Web Application: يشتغل من المتصفح على GitHub Pages، قابل للتثبيت (manifest + أيقونات + standalone)، ويفتح أوفلاين بـservice worker — من غير Push/مزامنة خلفية | manifest.webmanifest, sw.js, js/main.js | `e2e61` |
| 179 | Responsive Interface | واجهة متجاوبة موبايل أولًا | `css/app.css, ui/app-ui.js` | e2e: 390px viewport, no overflow |
| 203 | Command Architecture | Command Architecture: كل تعديل يمر بـ Store.commit | `core/store.js` | code review + e2e |
| 211 | International Text Engine | International Text Engine (نسخة الويب): RTL + تشكيل عربي | `engines/text-engine.js` | e2e: Arabic shaping pixels |
| 215 | Document Serialization | Document Serialization | `engines/document-engine.js` | unit: modelDoc/validateDocument |
| 216 | Import Validation | Import Validation للمشاريع المحفوظة | `engines/document-engine.js` | unit: sanitize malformed doc |
| 217 | Export Validation | Export Validation: فحص بنية الملفات الناتجة في الاختبارات | `tests/e2e4.mjs` | e2e4: PSD/PDF بنية سليمة |
| 218 | Background Autosave | Background Autosave | `engines/storage-engine.js` | e2e2: IndexedDB record |
| 275 | Graceful Degradation: لو التخزين المحلي متعطّل، التطبيق بيفتح والرسم شغال وشريط الحالة بيقول «الحفظ فشل» | engines/storage-engine.js (autosave), ui/app-ui.js | `e2e49` |
| 287 | Non-destructive Pipeline | Non-destructive Pipeline: كل الرسم واللون قابل لإعادة البناء | `engines/paint-engine.js, engines/color-engine.js` | e2e: undo replays ops |
| 289 | Selective Re-rendering: بِنمابات الطبقات متكاشة، والتركيب الكامل ٠٫١ms لـ١٣ طبقة و٠٫٢ms لـ٥٠ طبقة (bench-render · bench-heavy) — إعادة الرسم الجزئي اتقفلت بالقياس | engines/render-engine.js, tests/bench-heavy.mjs | `bench-heavy` |
| 293 | Smart Object Linking | Smart Object Linking: الطبقات المنسوخة بتشترك في نفس المصدر | `engines/smart-object-engine.js` | e2e7: نسختان + استبدال واحد |
| 343 | Empty States: رسالة صريحة في قائمة الطبقات عند فلتر بدون نتائج، وحالة فاضية للمشاريع | ui/sheets/layers-sheet.js, ui/sheets/projects-sheet.js | `e2e46` |
| 344 | Loading States: مؤشر «بيتحفظ…» ثم «محفوظ» في شريط الحالة | ui/app-ui.js (updateSaveState) | `e2e46` |
| 352 | Unit Tests: ٣٣ فحص Node على المحرّكات النقية (document/animation/path/text/shortcuts) + ٦٠ مجموعة E2E بـPuppeteer | tests/unit.mjs | `node tests/unit.mjs` |
| 354 | End-to-End Testing: ٦٢ مجموعة Puppeteer · ٦٢٢ فحص + ٣٣ فحص وحدة، بتشتغل محليًا وعلى الموقع الحيّ (tests/run-batch.mjs) | tests/e2e*.mjs, tests/unit.mjs, tests/run-batch.mjs | `run-batch 62/62` |
| 363 | Import Testing: مشروع JSON راجع بنفس التصميم، صورة PNG كطبقة، وملف تالف بيترفض برسالة | tests/e2e60.mjs | `e2e60` |
| 364 | Export Testing: PNG/JPEG/SVG/PSD/PDF بتواقيع ملفات حقيقية + ملف مشروع سليم | tests/e2e60.mjs | `e2e60` |
| 371 | RTL Testing | RTL Testing | `tests/e2e.mjs` | e2e: Arabic text + RTL UI |

## بنود بدأت جزئيًا

| # | البند | ما ينقص |
|---|---|---|
| 1 | تحليل التصميم وفهم مكوناته | مسار الاستخدام: ١٤ خطوة من فتح/رفع التصميم للتقرير النهائي — فتح · تحليل · ألوان · خطوط · فراغات · هندسة · ذكاء تخطيط · تشخيص · اقتراحات · معاينة · تطبيق/إلغاء · مقارنة بالمرجع · كشف طبقات · تنزيل التقرير — كل خطوة بتعمل شغلها الحقيقي وبتتعلّم لما يتم فعلًا (مفيش خطوات صورية) |
| 2 | اكتشاف العناصر والطبقات | اكتشاف العناصر والطبقات: فصل الخلفية + كل عنصر كطبقة شفافة بإحداثياته الأصلية + تصنيف الشكل (مستطيل/بيضاوي/خط/حر) + مناطق النص + تسمية وترتيب، مع علامة «تقريبي» على كل طبقة مستخرجة — ناقص قراءة الحروف (OCR) لأنها محتاجة موديل ومفتاح |
| 23 | تنفيذ سلسلة أوامر | محرك تعديل موحّد: كل تعديل بيتقدّم كاقتراح **مرحّل** (لسه ماغيّرش حاجة) → معاينة بالأرقام قبل/بعد → «تطبيق» أو «إلغاء»، والتطبيق بيدخل التاريخ **خطوة واحدة** (Undo/Redo)، والاسترجاع من نسخة محفوظة موجود في سجل الإصدارات |
| 41 | وكيل التصميم | وكيل التصميم (نسخة أوامر): مساعد بيفهم أوامر عربية محددة — «حلل التصميم» · «اعرض الفراغات» · «افحص الخطوط» · «حسّن المحاذاة» · «قارن بالمرجع» · «كام طبقة عندي» — وكل أمر بيشغّل قياس حقيقي ويرجّع أرقام، والتعديلات بتعدّي على محرك التعديل للموافقة. **مفيش LLM** فالأمر اللي برّه القايمة بيترفض بصراحة بدل ما يتخمّن |
| 80 | Visual Effects Engine | Visual Effects Engine: تأثيرات طبقة غير مدمّرة (ظل/حدود/توهج) + فلاتر (بلور/شارب/حبيبات/فينييت/موشن بلور/خريطة تدرّج) + انتقالات إطارات (تلاشي/سحب/مسح) — ناقص تأثيرات الفيديو (تصحيح ألوان على كليب) والـ3D |
| 88 | AI Layout Intelligence | AI Layout Intelligence (نسخة قياس): ١٣ بُعد مقاس — تسلسل بصري · توازن · تكوين · محاذاة · تقارب · تكرار · إيقاع · تباين · مساحة بيضاء · هوامش · نقطة تركيز · مسار بصري · شبكة — بأوزان بتتغيّر حسب نوع التصميم (بوستر/سوشيال/لوجو/مطبوعات/ويب) وهدفه، ودرجة كلية وأول ٣ أولويات. **بدون موديل** — كلها قياس من هندسة الطبقات والبكسلات، مش ذكاء اصطناعي مولّد |

## ما لم يُنفَّذ بعد (بصراحة)

مجموعات الطبقات، RAW/HDR، الفيديو والأنيميشن والـ3D، الوكلاء الذكية، الإضافات والمتاجر، الحسابات والمزامنة والتعاون، التطبيقات الأصلية.

## أدلة التحقق (٣٠ ديسمبر ٢٠٢٦)
- **١ تحليل التصميم**: لوحة «قِس التصميم» بـ٨ مقاييس مقاسة — `e2e358` ١٤/١٤ (تصميم سيء متعمّد = ٥ تحذيرات، نضيف = صفر) و`e2e359` ١١/١١ (صورة مسطّحة: OCR → سطور → مقاييس، والتباين من بكسلات السطر نفسه).
- **٥٠ Auto Alignment**: ٦ محاذاة + توزيع أفقي/رأسي في لوحة «ترتيب» — `e2e360` ١٥/١٥ على المنشور، كل زرار بـ`elementFromPoint`، والإحداثيات مقارَنة بالأرقام.
- **٥١ Smart Guides**: العتبة بقت ١٠px على الشاشة (كانت ١.٨px تحت الإصبع على زوم ٣٠٪) + مسافات متساوية + محاذاة سحب المجموعات — `e2e357` ٨/٨ بلمس حقيقي.
- **فئة القيمة الناقصة**: `e2e361` ١٩/١٩ — طبقة نص وطبقة شكل بكل خاصية محذوفة لوحدها (opacity · rotation · scaleX/Y · blend · visible · lineHeight) وكلهم بيرسموا.
| 1 | تحليل التصميم وفهم مكوناته | ٨ مقاييس مقاسة: تسلسل · تباين من بكسلات اللي تحت النص · هوامش · محاور · مسافات · اتزان · كثافة · تايبوغرافي — على تصميم مفتوح وعلى صورة مسطّحة (سطور OCR) | `engines/design-metrics.js, ui/sheets/metrics-sheet.js` | e2e358 (١٤/١٤) + e2e359 (١١/١١) على المنشور |
| 50 | Auto Alignment | ٦ محاذاة + توزيع أفقي/رأسي بمسافات متساوية، على صندوق التحديد أو على الصفحة | `engines/arrange.js, ui/sheets/smart-layout-sheet.js` | e2e360 (١٥/١٥) على المنشور |
| 51 | Smart Guides | عتبة المحاذاة ١٠px على الشاشة (كانت ١.٨px تحت الإصبع على زوم ٣٠٪) + مسافات متساوية + محاذاة سحب المجموعات | `engines/guides-engine.js, ui/canvas-view.js` | e2e357 (٨/٨) بلمس حقيقي على المنشور |
| 2 | اكتشاف العناصر والطبقات | مناطق مقاسة (ألوان + مكوّنات متصلة + كثافة حواف) بتصنيف خلفية/صورة/نص/شكل/خط + صندوق موضوع، في لوحة «عناصر التصميم» بمعاينة مرسومة | `engines/regions-engine.js, ui/sheets/elements-sheet.js` | e2e362 (١١/١١) + e2e363 (١١/١١) على المنشور |
| 18 | إزالة عناصر | «امسح» على أي منطقة: قناع + تعبئة انتشارية من الحلقة، طبقة مصحّحة فوق، والتراجع بيرجّع | `engines/remove-engine.js, ui/sheets/elements-sheet.js` | e2e364 (٩/٩) + e2e365 (٨/٨) على المنشور |
| 19 | إضافة عناصر | «انسخ» أي منطقة مقاسة كطبقة مستقلة بنفس المقاس والمكان (عنصر من صورة ينتقل لتصميم)، + إضافة نص/شكل من الأدوات الموجودة | `ui/sheets/elements-sheet.js` | e2e366 (١٠/١٠) على المنشور |
