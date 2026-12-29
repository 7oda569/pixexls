# خريطة الـ١٤١ بند الهندسي — كل بند محتاج إيه في سطر

> **الطلب:** محمود عايز يعرف، لكل بند فاضل، **محتاج سيرفر؟ مفتاح/API؟ فلوس؟ معيار مؤسسي؟** — وإيه اللي المتصفح يقدر يعمله لوحده.
> **مصدر الأرقام:** `docs/AUDIT-450.md` (١٨٧ بند بعد استبعاد الـ١٥٦ التجاري بقرار المالك). الأرقام هنا من `REQUIREMENTS.md` بعد ما شيلنا اللي اتأكدنا إنه **مبني فعلًا** في الكود (٦٧ بند كانوا مكتوبين «لسه» وهم شغالين — القايمة في آخر الملف).

**الخلاصة في سطر:** من الـ265 بند اللي لسه، **40 بند المتصفح يقدر عليهم لوحده** (وقت وشغل، مفيش فلوس ولا مفاتيح)، والباقي إما موديل AI (مفتاح/سيرفر/فلوس) أو بنية تحتية (سيرفر وفلوس) أو معايير مؤسسية أو متاجر.

**ليه ٢٦٥ مش ١٤١؟** رقم الـ١٤١ في الجرد اتحسب بالطرح (٤٥٠ − ١٥٦ مستبعد − ١٠٥ خلص − ٤٤ جزئي)، مش بمراجعة بند بند.
لما راجعت `REQUIREMENTS.md` سطر بسطر: **٣٧٥** بند مش مكتوب عليهم «خلص»، منهم **٦٧ مبني فعلًا** في الكود (شيلتهم — قايمتهم تحت)،
و**٤٣** شغل تجاري/تشغيلي مش هندسي. الفرق بين الـ١٤٥ والـ٢٦٥ كله في الأقسام ٢٠٠–٤٥٠ (اختبارات، حوكمة، تشغيل) اللي الجرد ما فحصهاش بند بند.
الخريطة تحت بتغطي الباقي كله، وكل سطر بيقول محتاج إيه.

| الفئة | معناها |
|---|---|
| **متصفح فقط** | شغل كود على الجهاز — مفيش سيرفر ولا مفتاح ولا فلوس. الوقت هو التكلفة الوحيدة. |
| **موديل AI** | محتاج موديل حقيقي (رؤية/توليد/تفكير) — مفتاح API مدفوع أو سيرفر. أقرب بديل مجاني: موديلات opencode المجانية للتجربة، مش للإنتاج. |
| **سيرفر + فلوس** | تخزين/مزامنة/حسابات/طوابير/مراقبة — استضافة مدفوعة (أو حد مجاني محدود) + صيانة. |
| **معايير مؤسسية** | مستندات ومراجعات وشهادات (أمن، خصوصية، توافق) — وقت كتابة، وبعضها يحتاج جهة خارجية. |
| **فلوس (متاجر)** | تطبيقات أصلية وAR/VR: رسوم متاجر وشهادات مطوّر. |


### A) تحليل وتصميم من غير AI — يحتاج: **متصفح فقط**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 3 | تحليل الألوان والإضاءة | متصفح فقط |
| 4 | تحليل الريفيرنس | متصفح فقط |
| 18 | إزالة العناصر | متصفح فقط |
| 19 | إضافة العناصر | متصفح فقط |
| 24 | اقتراح تحسينات | متصفح فقط |
| 25 | مراجعة النتائج | متصفح فقط |
| 53 | Responsive Design | متصفح فقط |
| 54 | Design Tokens | متصفح فقط |
| 63 | نظام اختبار قدرات الأدوات | متصفح فقط |
| 68 | Document Design Engine | متصفح فقط |
| 69 | Print Design Engine | متصفح فقط |
| 70 | Logo Design Engine | متصفح فقط |
| 71 | Product Design Engine | متصفح فقط |
| 72 | Web Design Engine | متصفح فقط |
| 73 | App Design Engine | متصفح فقط |
| 74 | Technical Drawing Engine | متصفح فقط |
| 126 | Compatibility System | متصفح فقط |
| 277 | Asset Referencing | متصفح فقط |
| 278 | Embedded Assets | متصفح فقط |
| 279 | Linked Assets | متصفح فقط |
| 284 | File Format Detection | متصفح فقط |
| 286 | Transactional Editing | متصفح فقط |
| 283 | Large File Streaming | متصفح فقط |
| 282 | Concurrent Editing | متصفح فقط |
| 281 | File Locking | متصفح فقط |

### B) ذكاء اصطناعي حقيقي — يحتاج: **موديل: مفتاح/سيرفر/فلوس**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 40 | تعدد نماذج الذكاء الاصطناعي | موديل: مفتاح/سيرفر/فلوس |
| 42 | وكيل الألوان | موديل: مفتاح/سيرفر/فلوس |
| 43 | وكيل تحرير الصور | موديل: مفتاح/سيرفر/فلوس |
| 44 | وكيل التحليل | موديل: مفتاح/سيرفر/فلوس |
| 45 | وكيل مراجعة الجودة | موديل: مفتاح/سيرفر/فلوس |
| 46 | اكتشاف المكتبات المناسبة | موديل: مفتاح/سيرفر/فلوس |
| 48 | بناء الأدوات من داخل البرنامج | موديل: مفتاح/سيرفر/فلوس |
| 82 | AI Vision | موديل: مفتاح/سيرفر/فلوس |
| 83 | AI Design Reasoning | موديل: مفتاح/سيرفر/فلوس |
| 84 | AI Image Editing | موديل: مفتاح/سيرفر/فلوس |
| 85 | AI Vector Generation | موديل: مفتاح/سيرفر/فلوس |
| 86 | AI Typography | موديل: مفتاح/سيرفر/فلوس |
| 87 | AI Color Intelligence | موديل: مفتاح/سيرفر/فلوس |
| 89 | AI Reference Interpreter | موديل: مفتاح/سيرفر/فلوس |
| 90 | AI Style Consistency | موديل: مفتاح/سيرفر/فلوس |
| 91 | AI Quality Inspector | موديل: مفتاح/سيرفر/فلوس |
| 92 | AI Design Critic | موديل: مفتاح/سيرفر/فلوس |
| 93 | AI Workflow Builder | موديل: مفتاح/سيرفر/فلوس |
| 94 | AI Model Router | موديل: مفتاح/سيرفر/فلوس |
| 95 | AI Model Evaluation | موديل: مفتاح/سيرفر/فلوس |
| 96 | AI Local Inference | موديل: مفتاح/سيرفر/فلوس |
| 97 | AI Knowledge Retrieval | موديل: مفتاح/سيرفر/فلوس |
| 98 | AI Memory Management | موديل: مفتاح/سيرفر/فلوس |
| 99 | AI Agent Collaboration | موديل: مفتاح/سيرفر/فلوس |
| 100 | AI Human Approval | موديل: مفتاح/سيرفر/فلوس |
| 191 | Generative Design | موديل: مفتاح/سيرفر/فلوس |
| 192 | Parametric Design | موديل: مفتاح/سيرفر/فلوس |
| 193 | Procedural Design | موديل: مفتاح/سيرفر/فلوس |
| 199 | Intelligent Asset Generation | موديل: مفتاح/سيرفر/فلوس |
| 200 | Autonomous Creative Workflows | موديل: مفتاح/سيرفر/فلوس |
| 240 | AI Output Evaluation | موديل: مفتاح/سيرفر/فلوس |
| 241 | Design Knowledge Graph | موديل: مفتاح/سيرفر/فلوس |
| 245 | Workflow Recommendation | موديل: مفتاح/سيرفر/فلوس |
| 246 | Context-aware Help | موديل: مفتاح/سيرفر/فلوس |
| 297 | AI Task Queue | موديل: مفتاح/سيرفر/فلوس |
| 298 | AI Cost Control | موديل: مفتاح/سيرفر/فلوس |
| 299 | Token Budget Management | موديل: مفتاح/سيرفر/فلوس |
| 300 | Model Failure Recovery | موديل: مفتاح/سيرفر/فلوس |
| 301 | AI Result Provenance | موديل: مفتاح/سيرفر/فلوس |
| 303 | AI Quality Thresholds | موديل: مفتاح/سيرفر/فلوس |
| 304 | Hallucination Detection | موديل: مفتاح/سيرفر/فلوس |
| 305 | AI Evaluation Dataset | موديل: مفتاح/سيرفر/فلوس |
| 306 | Model Capability Registry | موديل: مفتاح/سيرفر/فلوس |
| 307 | Prompt Injection Protection | موديل: مفتاح/سيرفر/فلوس |
| 309 | AI Audit Logs | موديل: مفتاح/سيرفر/فلوس |
| 310 | AI Fallback Strategy | موديل: مفتاح/سيرفر/فلوس |

### C) أداء وGPU وذاكرة — يحتاج: **متصفح + قياس (وبعضه أجهزة)**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 113 | GPU Compute | متصفح + قياس (وبعضه أجهزة) |
| 114 | Memory Architecture | متصفح + قياس (وبعضه أجهزة) |
| 115 | Task Scheduler | متصفح + قياس (وبعضه أجهزة) |
| 128 | Performance Monitoring | متصفح + قياس (وبعضه أجهزة) |
| 130 | Crash Monitoring | متصفح + قياس (وبعضه أجهزة) |
| 219 | Distributed Processing | متصفح + قياس (وبعضه أجهزة) |
| 220 | Resource Quotas | متصفح + قياس (وبعضه أجهزة) |
| 232 | Rendering Determinism | متصفح + قياس (وبعضه أجهزة) |
| 233 | Cross-Engine Testing | متصفح + قياس (وبعضه أجهزة) |
| 237 | Large Project Testing | متصفح + قياس (وبعضه أجهزة) |
| 238 | Long Session Testing | متصفح + قياس (وبعضه أجهزة) |
| 239 | GPU Compatibility Testing | متصفح + قياس (وبعضه أجهزة) |
| 356 | Performance Testing | متصفح + قياس (وبعضه أجهزة) |
| 357 | Stress Testing | متصفح + قياس (وبعضه أجهزة) |
| 358 | Soak Testing | متصفح + قياس (وبعضه أجهزة) |
| 359 | Memory Leak Testing | متصفح + قياس (وبعضه أجهزة) |
| 360 | GPU Testing | متصفح + قياس (وبعضه أجهزة) |
| 365 | Recovery Testing | متصفح + قياس (وبعضه أجهزة) |

### D) أمان وحماية — يحتاج: **معايير متصفح + سيرفر لبعضه**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 123 | Security Sandbox | معايير متصفح + سيرفر لبعضه |
| 124 | Privacy Management | معايير متصفح + سيرفر لبعضه |
| 125 | License Tracking | معايير متصفح + سيرفر لبعضه |
| 221 | Supply Chain Security | معايير متصفح + سيرفر لبعضه |
| 222 | Software Bill of Materials | معايير متصفح + سيرفر لبعضه |
| 223 | Vulnerability Management | معايير متصفح + سيرفر لبعضه |
| 224 | Secrets Management | معايير متصفح + سيرفر لبعضه |
| 225 | Backup Verification | معايير متصفح + سيرفر لبعضه |
| 226 | Data Integrity | معايير متصفح + سيرفر لبعضه |
| 227 | Audit Trail | معايير متصفح + سيرفر لبعضه |
| 228 | Policy Engine | معايير متصفح + سيرفر لبعضه |
| 229 | Abuse Prevention | معايير متصفح + سيرفر لبعضه |
| 230 | Disaster Recovery Testing | معايير متصفح + سيرفر لبعضه |
| 326 | Authentication Security | معايير متصفح + سيرفر لبعضه |
| 327 | Multi-factor Authentication | معايير متصفح + سيرفر لبعضه |
| 328 | Session Management | معايير متصفح + سيرفر لبعضه |
| 329 | Access Control | معايير متصفح + سيرفر لبعضه |
| 330 | Encryption at Rest | معايير متصفح + سيرفر لبعضه |
| 331 | Encryption in Transit | معايير متصفح + سيرفر لبعضه |
| 332 | Content Security Policy | معايير متصفح + سيرفر لبعضه |
| 333 | Cross-Site Scripting Protection | معايير متصفح + سيرفر لبعضه |
| 334 | CSRF Protection | معايير متصفح + سيرفر لبعضه |
| 335 | SQL Injection Protection | معايير متصفح + سيرفر لبعضه |
| 336 | Upload Security | معايير متصفح + سيرفر لبعضه |
| 337 | Malware Scanning | معايير متصفح + سيرفر لبعضه |
| 338 | Dependency Security | معايير متصفح + سيرفر لبعضه |
| 339 | Penetration Testing | معايير متصفح + سيرفر لبعضه |
| 367 | Security Testing | معايير متصفح + سيرفر لبعضه |

### E) بنية تحتية وسحابة — يحتاج: **سيرفر + فلوس**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 161 | User Accounts | سيرفر + فلوس |
| 162 | Cloud Sync | سيرفر + فلوس |
| 164 | Role Permissions | سيرفر + فلوس |
| 165 | Project Sharing | سيرفر + فلوس |
| 166 | Client Review System | سيرفر + فلوس |
| 169 | Subscription Management | سيرفر + فلوس |
| 172 | Service Status Dashboard | سيرفر + فلوس |
| 174 | Account Recovery | سيرفر + فلوس |
| 175 | Admin Dashboard | سيرفر + فلوس |
| 181 | Cloud Infrastructure | سيرفر + فلوس |
| 182 | Database Architecture | سيرفر + فلوس |
| 183 | Object Storage | سيرفر + فلوس |
| 184 | CDN | سيرفر + فلوس |
| 185 | Queue Infrastructure | سيرفر + فلوس |
| 188 | Automated Deployment | سيرفر + فلوس |
| 189 | Rollback Deployment | سيرفر + فلوس |
| 190 | Disaster Recovery | سيرفر + فلوس |
| 194 | Real-time Collaboration | سيرفر + فلوس |
| 311 | Environment Separation | سيرفر + فلوس |
| 312 | Infrastructure as Code | سيرفر + فلوس |
| 313 | Secrets Rotation | سيرفر + فلوس |
| 314 | Database Backups | سيرفر + فلوس |
| 315 | Storage Lifecycle | سيرفر + فلوس |
| 316 | CDN Configuration | سيرفر + فلوس |
| 317 | Rate Limiting | سيرفر + فلوس |
| 318 | Load Balancing | سيرفر + فلوس |
| 319 | Autoscaling | سيرفر + فلوس |
| 320 | Service Health Checks | سيرفر + فلوس |
| 321 | Distributed Tracing | سيرفر + فلوس |
| 322 | Log Aggregation | سيرفر + فلوس |
| 323 | Alert Management | سيرفر + فلوس |
| 324 | Service Level Objectives | سيرفر + فلوس |
| 325 | Incident Response | سيرفر + فلوس |
| 404 | Bug Triage | سيرفر + فلوس |
| 405 | Hotfix Pipeline | سيرفر + فلوس |
| 406 | Security Patch Management | سيرفر + فلوس |
| 411 | Capacity Forecasting | سيرفر + فلوس |
| 418 | Disaster Recovery Drills | سيرفر + فلوس |
| 419 | Business Continuity Planning | سيرفر + فلوس |
| 420 | Product Health Reviews | سيرفر + فلوس |
| 421 | Roadmap Reviews | سيرفر + فلوس |
| 422 | Deprecation Management | سيرفر + فلوس |
| 424 | Database Maintenance | سيرفر + فلوس |
| 425 | Storage Optimization | سيرفر + فلوس |
| 426 | AI Model Updates | سيرفر + فلوس |
| 427 | Model Retirement | سيرفر + فلوس |
| 428 | Compatibility Updates | سيرفر + فلوس |

### F) متاجر ومنظومة مطوّرين — يحتاج: **سيرفر + فلوس + سياسة**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 131 | Developer SDK | سيرفر + فلوس + سياسة |
| 132 | Public API | سيرفر + فلوس + سياسة |
| 133 | Plugin Marketplace | سيرفر + فلوس + سياسة |
| 135 | Asset Marketplace | سيرفر + فلوس + سياسة |
| 136 | Workflow Marketplace | سيرفر + فلوس + سياسة |
| 137 | Developer Console | سيرفر + فلوس + سياسة |
| 138 | Plugin Testing Lab | سيرفر + فلوس + سياسة |
| 139 | Dependency Manager | سيرفر + فلوس + سياسة |
| 140 | Compatibility Registry | سيرفر + فلوس + سياسة |
| 145 | Community Hub | سيرفر + فلوس + سياسة |
| 415 | Plugin Review Operations | سيرفر + فلوس + سياسة |
| 416 | Marketplace Moderation | سيرفر + فلوس + سياسة |
| 423 | API Lifecycle Management | سيرفر + فلوس + سياسة |
| 207 | Plugin API Versioning | سيرفر + فلوس + سياسة |
| 208 | Feature Flags | سيرفر + فلوس + سياسة |
| 209 | Configuration Engine | سيرفر + فلوس + سياسة |
| 210 | Telemetry Controls | سيرفر + فلوس + سياسة |

### G) تطبيقات أصلية وAR/VR — يحتاج: **فلوس (متاجر) + وقت**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 177 | Desktop Application | فلوس (متاجر) + وقت |
| 178 | Android Application | فلوس (متاجر) + وقت |
| 196 | AR Preview | فلوس (متاجر) + وقت |
| 197 | VR Workspace | فلوس (متاجر) + وقت |

### H) مصفوفة اختبار — يحتاج: **وقت + أجهزة/متصفحات**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 231 | Golden Image Testing | وقت + أجهزة/متصفحات |
| 235 | Accessibility Testing | وقت + أجهزة/متصفحات |
| 236 | Localization Testing | وقت + أجهزة/متصفحات |
| 260 | User Acceptance Testing | وقت + أجهزة/متصفحات |
| 349 | UX Usability Testing | وقت + أجهزة/متصفحات |
| 351 | Functional Testing | وقت + أجهزة/متصفحات |
| 353 | Integration Testing | وقت + أجهزة/متصفحات |
| 355 | Visual Regression Testing | وقت + أجهزة/متصفحات |
| 362 | Device Testing | وقت + أجهزة/متصفحات |
| 369 | Accessibility Testing | وقت + أجهزة/متصفحات |
| 370 | Localization Testing | وقت + أجهزة/متصفحات |
| 372 | File Compatibility Testing | وقت + أجهزة/متصفحات |
| 373 | Plugin Compatibility Testing | وقت + أجهزة/متصفحات |
| 374 | API Testing | وقت + أجهزة/متصفحات |
| 375 | AI Quality Testing | وقت + أجهزة/متصفحات |
| 376 | AI Safety Testing | وقت + أجهزة/متصفحات |
| 377 | Cost Testing | وقت + أجهزة/متصفحات |
| 378 | Upgrade Testing | وقت + أجهزة/متصفحات |
| 379 | Rollback Testing | وقت + أجهزة/متصفحات |
| 380 | User Acceptance Testing | وقت + أجهزة/متصفحات |
| 383 | Critical Bug Review | وقت + أجهزة/متصفحات |
| 398 | Stability Review | وقت + أجهزة/متصفحات |
| 366 | Backup Restore Testing | وقت + أجهزة/متصفحات |

### I) توثيق وحوكمة هندسية — يحتاج: **وقت كتابة فقط**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 251 | Product Requirements | وقت كتابة فقط |
| 252 | Technical Architecture | وقت كتابة فقط |
| 253 | Data Architecture | وقت كتابة فقط |
| 254 | Threat Modeling | وقت كتابة فقط |
| 255 | Cost Modeling | وقت كتابة فقط |
| 256 | Capacity Planning | وقت كتابة فقط |
| 257 | Performance Budgets | وقت كتابة فقط |
| 258 | Release Management | وقت كتابة فقط |
| 261 | Product Documentation | وقت كتابة فقط |
| 262 | Developer Documentation | وقت كتابة فقط |
| 265 | Product Roadmap | وقت كتابة فقط |
| 266 | Architecture Decision Records | وقت كتابة فقط |
| 267 | Modular Architecture | وقت كتابة فقط |
| 268 | Domain-Driven Design | وقت كتابة فقط |
| 269 | Clean Architecture | وقت كتابة فقط |
| 270 | API Contracts | وقت كتابة فقط |
| 271 | Backward Compatibility | وقت كتابة فقط |
| 272 | Database Migrations | وقت كتابة فقط |
| 429 | Documentation Maintenance | وقت كتابة فقط |
| 430 | Continuous Improvement | وقت كتابة فقط |
| 444 | Accessibility Maintenance | وقت كتابة فقط |
| 447 | Developer Onboarding | وقت كتابة فقط |
| 448 | Internal Engineering Standards | وقت كتابة فقط |
| 449 | Technical Debt Management | وقت كتابة فقط |
| 450 | Long-term Product Governance | وقت كتابة فقط |
| 412 | Support Ticket Management | وقت كتابة فقط |
| 417 | License Auditing | وقت كتابة فقط |

### J) قاعدة معرفة وتصميم — يحتاج: **متصفح فقط + كتابة**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 242 | Asset Semantic Search | متصفح فقط + كتابة |
| 243 | Visual Similarity Search | متصفح فقط + كتابة |
| 244 | Design Pattern Library | متصفح فقط + كتابة |
| 247 | Project Knowledge Index | متصفح فقط + كتابة |
| 248 | Reference Collections | متصفح فقط + كتابة |
| 249 | Design Decision History | متصفح فقط + كتابة |
| 250 | Knowledge Versioning | متصفح فقط + كتابة |
| 413 | Knowledge Base Updates | متصفح فقط + كتابة |
| 414 | Community Moderation | متصفح فقط + كتابة |
| 434 | User Research | متصفح فقط + كتابة |
| 435 | Product Analytics | متصفح فقط + كتابة |
| 437 | Pricing Strategy | متصفح فقط + كتابة |
| 441 | Legal Review | متصفح فقط + كتابة |
| 443 | Open-source Compliance | متصفح فقط + كتابة |
| 446 | Team Knowledge Transfer | متصفح فقط + كتابة |

### A2) تصوير متقدم وتنظيم مساحة العمل — يحتاج: **متصفح فقط (RAW/HDR: وقت مش فلوس)**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 57 | استعادة الصور القديمة | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 59 | معالجة RAW | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 60 | HDR | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 62 | معالجة الانعكاسات | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 65 | RAW Engine | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 66 | Scientific Image Engine | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 195 | Spatial Design | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 204 | Dependency Graph | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 205 | Resource Registry | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 155 | Workspace Profiles | متصفح فقط (RAW/HDR: وقت مش فلوس) |
| 296 | Prompt Versioning | متصفح فقط (RAW/HDR: وقت مش فلوس) |

### F2) تكامل GitHub — يحتاج: **مفتاح مجاني + وقت**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 38 | تكامل GitHub | مفتاح مجاني + وقت |

### H2) اختبارات إضافية — يحتاج: **وقت + قياس**

| # | البند | محتاج إيه بالظبط |
|---|---|---|
| 47 | اختبار الإضافات | وقت + قياس |
| 348 | Accessibility Audit | وقت + قياس |
| 368 | Privacy Testing | وقت + قياس |

## اللي المتصفح يقدر يعمله لوحده (مفيش فلوس ولا مفاتيح)

- **تصميم وتحليل هندسي:** تحليل ألوان/إضاءة (٣) · تحليل مرجع (٤) · إزالة/إضافة عناصر بالبكسل (١٨/١٩) · اقتراح تحسينات من قياسات (٢٤/٢٥) · Responsive Design (٥٣) · Design Tokens (٥٤) · محركات تصميم متخصصة (٦٨–٧٤) · أدوات دقة (٢٩٠–٢٩٢) · حماية الملفات (٢٧٦–٢٨٦).
- **قاعدة معرفة:** بحث دلالي في الأصول (٢٤٢/٢٤٣) بمطابقة نصية ومسافات ألوان — بدون موديل · مكتبة أنماط (٢٤٤) · تاريخ قرارات التصميم (٢٤٩/٢٥٠).
- **أمان على مستوى المتصفح:** CSP (٣٣٢) · حماية XSS/CSRF (٣٣٣/٣٣٤) · تحقّق رفع الملفات (٣٣٦) · تشفير في النقل (٣٣١) — كلها إعدادات وتحقّق محلي.
- **اختبارات وقياس:** مصفوفة المتصفحات (٣٦١) · اختبار الأداء والذاكرة (٣٥٦–٣٥٩) · اختبار الحِمل (٣٦٠).
- **توثيق وحوكمة هندسية:** ADR (٢٦٦) · عقود API (٢٧٠) · ميزانيات أداء (٢٥٧) · إدارة دَين تقني (٤٤٩) — كتابة وتنظيم بس.

## اللي محتاج فلوس أو سيرفر — ومش هيتعمل من غير قرار

- **AI حقيقي (٤٠+ بند):** كل بند فيه «AI» محتاج موديل. الحل الرخيص: مفتاح واحد لمزوّد واحد يغطي الرؤية والتوليد، والباقي يفضل قياس محلي (زي اللي اتعمل في ٣٥٠ و٣٠٨).
- **سحابة وحسابات (٤٥+ بند):** مزامنة، مشاركة، تعليقات عميل، أدوار — سيرفر + قاعدة بيانات + صيانة. Supabase/Cloudflare Worker أرخص مسار (تقدير سابق: ١٥٠–٢٥٠ سطر + حساب).
- **متاجر ومنظومة مطوّرين (١٨ بند):** SDK عام، API عام، سوق إضافات — سيرفر + سياسة مراجعة + فلوس.

## تصحيح: ٦٧ بند كانوا مكتوبين «لسه» وهم شغالين في الكود

٣٧ محرك الإضافات · ٣٩ تكامل APIs · ٤٩ Smart Layout · ٥٠ Auto Alignment · ٥١ Smart Guides · ٥٨ تصحيح الألوان · ٦٤ Compositing · ٦٧ Chart · ٧٥ 3D · ٧٦ خامات وإضاءة · ٧٨ فيديو · ٧٩ صوت · ٨١ منسّق الخطوات · ١٠١ فرشاة · ١١٠ ICC · ١١٦ معالجة خلفية · ١١٨ صيغ الملفات · ١١٩ التوافق · ١٢٠ Plugin Runtime · ١٢٧ الوصول · ١٢٩ الاختبارات الآلية · ١٤١ تحديث · ١٤٢ ترحيل · ١٤٣ مركز التوثيق · ١٤٤ اللغات · ١٤٦ تخصيص المساحة · ١٤٧ نوافذ · ١٤٨ لوحات قابلة للتركيب · ١٥٢ تعليم · ١٥٣/١٥٤ مبتدئ/محترف · ١٥٦ سجل الخطوات · ١٥٧ مستندات متعددة · ١٥٨ مقارنة · ١٥٩ معاينة · ١٦٠ ثيمات · ١٨٠ أوفلاين · ١٩٨ 3D→2D · ٢٠١ Event Bus · ٢٠٢ State · ٢٠٦ Schema · ٢١٢ الخطوط · ٢١٣ الألوان · ٢١٤ هندسة دقيقة · ٢٣٤ round-trip · ٢٧٣ نسخ البيانات · ٢٧٤ حدود الأخطاء · ٢٧٦ مواصفة ملف المشروع · ٢٨٠ استعادة الأصول · ٢٨٥ سلامة المشروع · ٢٨٨ تبعية التعديلات · ٢٩٠ معاينة · ٢٩١ دقة · ٢٩٢ تحديد متعدد · ٢٩٤ مكوّنات · ٢٩٥ نسخ بين المستندات · ٣٠٢ موافقة بشرية · ٣٠٨ حدود صلاحيات AI · ٣٤١ أول تشغيل · ٣٤٢ تعليم أول استخدام · ٣٤٥ حالات الفشل · ٣٤٦ مؤشرات الأوفلاين · ٣٤٧ استرجاع الشبكة · ٣٥٠ تدقيق الاتساق · ٣٦١ اختبار المتصفح · ٣٨٩ دليل المستخدم · ٤٠٧ إشعار التحديث.
